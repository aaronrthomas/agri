import { query, queryOne, withTransaction } from '../config/db';
import { EquipmentStatus } from '../types/enums';
import { generateDocumentCode } from '../utils/codeGenerator';
import { NotFoundError } from '../utils/errors';
import { parsePagination, toNum } from '../utils/response';
import { auditService } from './audit.service';
import { deleteRecord } from './deleteRecord';
import { settingsService } from './settings.service';

// Standard rate of a category (alias c). All small tools share one rate.
const CATEGORY_RATE_JOIN = `
  LEFT JOIN LATERAL (
    SELECT rs.id AS service_id, rc.billing_unit, rc.rate_amount, rc.deposit_amount
    FROM rental_services rs
    JOIN rate_cards rc ON rc.rental_service_id = rs.id AND rc.farmer_group_id IS NULL AND rc.is_active
      AND rc.effective_from <= NOW() AND (rc.effective_to IS NULL OR rc.effective_to >= NOW())
    WHERE rs.is_active AND (rs.equipment_category_id = c.id OR (c.is_small_tool AND rs.code = 'SMALL_TOOLS'))
    ORDER BY rs.equipment_category_id = c.id DESC, rc.effective_from DESC LIMIT 1
  ) rate ON true`;

export const equipmentService = {
  async listCategories() {
    const res = await query(
      `SELECT c.id, c.code, c.name, c.description, c.is_small_tool AS "isSmallTool",
              c.requires_hour_meter AS "requiresHourMeter",
              c.default_service_interval_hrs AS "defaultServiceIntervalHrs",
              (SELECT COUNT(*)::int FROM equipment e WHERE e.category_id = c.id AND e.is_active = true) AS "equipmentCount",
              rate.service_id AS "rentalServiceId", rate.billing_unit AS "billingUnit",
              rate.rate_amount AS "rateAmount", rate.deposit_amount AS "depositAmount"
       FROM equipment_categories c ${CATEGORY_RATE_JOIN}
       ORDER BY c.name ASC`,
    );
    return res.rows;
  },

  async listEquipment(params: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(params);
    const conds: string[] = ['e.is_active = true'];
    const values: unknown[] = [];

    if (typeof params.categoryId === 'string') { values.push(params.categoryId); conds.push(`e.category_id = $${values.length}`); }
    if (typeof params.categoryCode === 'string') { values.push(params.categoryCode); conds.push(`c.code = $${values.length}`); }
    if (typeof params.status === 'string') { values.push(params.status as EquipmentStatus); conds.push(`e.status = $${values.length}`); }
    if (params.isSmallTool === 'true' || params.isSmallTool === 'false') {
      values.push(params.isSmallTool === 'true');
      conds.push(`c.is_small_tool = $${values.length}`);
    }
    if (typeof params.search === 'string' && params.search.trim()) {
      values.push(`%${params.search.trim()}%`);
      const idx = values.length;
      conds.push(`(e.name ILIKE $${idx} OR e.equipment_code ILIKE $${idx} OR e.registration_number ILIKE $${idx} OR e.serial_number ILIKE $${idx})`);
    }

    const where = `WHERE ${conds.join(' AND ')}`;
    const countRes = await query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM equipment e JOIN equipment_categories c ON c.id = e.category_id ${where}`,
      values,
    );
    const total = Number(countRes.rows[0]?.count ?? 0);

    const warningHrs = await settingsService.getNumber('maintenance.service_due_warning_hours', 25);
    values.push(limit, skip);
    const res = await query(
      `SELECT e.id, e.equipment_code AS "equipmentCode", e.name, e.registration_number AS "registrationNumber",
              e.serial_number AS "serialNumber", e.brand, e.model_name AS "modelName",
              e.purchase_date AS "purchaseDate", e.purchase_cost AS "purchaseCost",
              e.condition, e.status, e.current_location AS "currentLocation",
              e.hour_meter_reading AS "hourMeterReading", e.service_interval_hrs AS "serviceIntervalHrs",
              e.last_service_date AS "lastServiceDate", e.next_service_due_hours AS "nextServiceDueHours",
              e.default_deposit_amt AS "defaultDepositAmt", e.notes,
              rate.service_id AS "rentalServiceId", rate.billing_unit AS "billingUnit", rate.rate_amount AS "rateAmount",
              (SELECT COUNT(*)::int FROM jobs j WHERE j.equipment_id = e.id AND j.status = 'COMPLETED') AS "completedJobs",
              (SELECT COALESCE(SUM(fr.total_cost), 0) FROM fuel_records fr WHERE fr.equipment_id = e.id) AS "fuelCost",
              (SELECT f.full_name FROM jobs j JOIN bookings b ON b.id = j.booking_id JOIN farmers f ON f.id = b.farmer_id
               WHERE j.equipment_id = e.id AND j.status = 'IN_PROGRESS' LIMIT 1) AS "currentFarmerName",
              json_build_object('id', c.id, 'code', c.code, 'name', c.name, 'isSmallTool', c.is_small_tool) AS category,
              CASE WHEN v.id IS NOT NULL THEN json_build_object('id', v.id, 'name', v.name, 'district', v.district) ELSE NULL END AS "currentVillage"
       FROM equipment e
       JOIN equipment_categories c ON c.id = e.category_id
       LEFT JOIN villages v ON v.id = e.current_village_id
       ${CATEGORY_RATE_JOIN}
       ${where}
       ORDER BY c.is_small_tool, c.name ASC, e.equipment_code ASC
       LIMIT $${values.length - 1} OFFSET $${values.length}`,
      values,
    );

    const items = res.rows.map((eq: any) => {
      const current = toNum(eq.hourMeterReading);
      const due = eq.nextServiceDueHours !== null ? toNum(eq.nextServiceDueHours) : null;
      const serviceStatus = due === null ? 'NOT_SCHEDULED' : current >= due ? 'OVERDUE' : due - current <= warningHrs ? 'DUE_SOON' : 'OK';
      return { ...eq, serviceStatus, hoursUntilService: due !== null ? Math.round((due - current) * 100) / 100 : null };
    });

    return { items, total, page, limit };
  },

  async getEquipmentById(id: string) {
    const eq = await queryOne<any>(
      `SELECT e.*, json_build_object('id', c.id, 'code', c.code, 'name', c.name, 'isSmallTool', c.is_small_tool) AS category,
              CASE WHEN v.id IS NOT NULL THEN json_build_object('id', v.id, 'name', v.name) ELSE NULL END AS "currentVillage"
       FROM equipment e
       JOIN equipment_categories c ON c.id = e.category_id
       LEFT JOIN villages v ON v.id = e.current_village_id
       WHERE e.id = $1`,
      [id],
    );
    if (!eq) throw new NotFoundError('Equipment not found');

    const [ops, maints, subsidies] = await Promise.all([
      query('SELECT id, operator_code AS "operatorCode", full_name AS "fullName", mobile_number AS "mobileNumber" FROM operators WHERE default_equipment_id = $1', [id]),
      query('SELECT * FROM maintenance_records WHERE equipment_id = $1 ORDER BY reported_date DESC LIMIT 10', [id]),
      query('SELECT * FROM subsidy_claims WHERE equipment_id = $1', [id]),
    ]);
    return { ...eq, assignedOperators: ops.rows, maintenanceRecords: maints.rows, subsidyClaims: subsidies.rows };
  },

  async createEquipment(data: any, actorId?: string) {
    const cat = await queryOne<any>('SELECT * FROM equipment_categories WHERE id = $1', [data.categoryId]);
    if (!cat) throw new NotFoundError('Equipment category not found');

    const defaultInterval = await settingsService.getNumber('maintenance.default_service_interval_hours', 250);
    const interval = data.serviceIntervalHrs ?? (cat.default_service_interval_hrs ? toNum(cat.default_service_interval_hrs) : defaultInterval);
    const hourMeter = data.hourMeterReading ?? 0;

    const eq = await withTransaction(async (client) => {
      const code = data.equipmentCode || (await generateDocumentCode(client, cat.code.slice(0, 3).toUpperCase()));
      return queryOne<any>(
        `INSERT INTO equipment (
           equipment_code, name, category_id, registration_number, serial_number, brand, model_name,
           purchase_date, purchase_cost, condition, status, current_location, current_village_id,
           hour_meter_reading, service_interval_hrs, last_service_date, next_service_due_hours, default_deposit_amt, notes
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
         RETURNING id, equipment_code AS "equipmentCode", name, status, condition, hour_meter_reading AS "hourMeterReading"`,
        [
          code, data.name, data.categoryId, data.registrationNumber ?? null, data.serialNumber ?? null,
          data.brand ?? null, data.modelName ?? null,
          data.purchaseDate ? new Date(data.purchaseDate) : null, data.purchaseCost ?? null,
          data.condition ?? 'GOOD', data.status ?? 'AVAILABLE', data.currentLocation ?? null, data.currentVillageId ?? null,
          hourMeter, cat.requires_hour_meter ? interval : data.serviceIntervalHrs ?? null,
          data.lastServiceDate ? new Date(data.lastServiceDate) : null,
          data.nextServiceDueHours ?? (cat.requires_hour_meter ? hourMeter + interval : null),
          data.defaultDepositAmt ?? null, data.notes ?? null,
        ],
        client,
      );
    });

    await auditService.log({
      userId: actorId,
      action: 'CREATE_EQUIPMENT',
      entityType: 'EQUIPMENT',
      entityId: eq?.id,
      newValues: { equipmentCode: eq?.equipmentCode, name: eq?.name, status: eq?.status },
    });
    return eq;
  },

  async updateEquipment(id: string, data: any, actorId?: string) {
    const existing = await queryOne<any>('SELECT * FROM equipment WHERE id = $1', [id]);
    if (!existing) throw new NotFoundError('Equipment not found');

    const updated = await queryOne<any>(
      `UPDATE equipment
       SET name = COALESCE($1, name),
           condition = COALESCE($2, condition),
           status = COALESCE($3, status),
           current_location = COALESCE($4, current_location),
           current_village_id = COALESCE($5, current_village_id),
           hour_meter_reading = COALESCE($6, hour_meter_reading),
           service_interval_hrs = COALESCE($7, service_interval_hrs),
           last_service_date = COALESCE($8, last_service_date),
           next_service_due_hours = COALESCE($9, next_service_due_hours),
           notes = COALESCE($10, notes),
           is_active = COALESCE($11, is_active),
           registration_number = NULLIF(COALESCE($12, registration_number), ''),
           updated_at = NOW()
       WHERE id = $13
       RETURNING id, equipment_code AS "equipmentCode", name, status, condition, hour_meter_reading AS "hourMeterReading"`,
      [
        data.name ?? null, data.condition ?? null, data.status ?? null, data.currentLocation ?? null,
        data.currentVillageId ?? null, data.hourMeterReading ?? null, data.serviceIntervalHrs ?? null,
        data.lastServiceDate ? new Date(data.lastServiceDate) : null,
        data.nextServiceDueHours ?? null, data.notes ?? null, data.isActive ?? null,
        data.registrationNumber ?? null, id,
      ],
    );

    await auditService.log({
      userId: actorId,
      action: 'UPDATE_EQUIPMENT',
      entityType: 'EQUIPMENT',
      entityId: id,
      oldValues: { status: existing.status, condition: existing.condition },
      newValues: { status: updated?.status, condition: updated?.condition },
    });
    return updated;
  },

  async deleteEquipment(id: string, actorId: string) {
    return deleteRecord(id, actorId, {
      table: 'equipment', entityType: 'EQUIPMENT', label: 'Equipment', nameColumn: 'name',
      links: [
        ['bookings', 'requested_equipment_id', 'booking(s)'],
        ['jobs', 'equipment_id', 'job(s)'],
        ['tool_rentals', 'equipment_id', 'tool rental(s)'],
        ['fuel_records', 'equipment_id', 'fuel record(s)'],
        ['maintenance_records', 'equipment_id', 'maintenance record(s)'],
        ['subsidy_claims', 'equipment_id', 'subsidy claim(s)'],
      ],
    });
  },

  async getEquipmentHistory(id: string) {
    const equipment = await queryOne(
      'SELECT id, equipment_code AS "equipmentCode", name, status, hour_meter_reading AS "hourMeterReading" FROM equipment WHERE id = $1',
      [id],
    );
    if (!equipment) throw new NotFoundError('Equipment not found');

    const [jobs, toolRentals, maintenanceRecords, fuelRecords] = await Promise.all([
      query(
        `SELECT j.*, b.booking_code AS "bookingCode", f.full_name AS "farmerName", v.name AS "villageName",
                o.full_name AS "operatorName", jm.total_operating_hours AS "totalOperatingHours", jm.completed_area_acres AS "completedAreaAcres"
         FROM jobs j
         JOIN bookings b ON b.id = j.booking_id
         JOIN farmers f ON f.id = b.farmer_id
         JOIN villages v ON v.id = b.village_id
         JOIN operators o ON o.id = j.operator_id
         LEFT JOIN job_measurements jm ON jm.job_id = j.id
         WHERE j.equipment_id = $1 ORDER BY j.created_at DESC`,
        [id],
      ),
      query(
        `SELECT tr.*, f.farmer_code AS "farmerCode", f.full_name AS "farmerName"
         FROM tool_rentals tr JOIN farmers f ON f.id = tr.farmer_id
         WHERE tr.equipment_id = $1 ORDER BY tr.issue_date DESC`,
        [id],
      ),
      query('SELECT * FROM maintenance_records WHERE equipment_id = $1 ORDER BY reported_date DESC', [id]),
      query('SELECT * FROM fuel_records WHERE equipment_id = $1 ORDER BY refill_date DESC', [id]),
    ]);

    return { equipment, jobs: jobs.rows, toolRentals: toolRentals.rows, maintenanceRecords: maintenanceRecords.rows, fuelRecords: fuelRecords.rows };
  },
};
