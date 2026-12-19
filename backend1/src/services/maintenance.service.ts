import { DbClient, query, queryOne, withTransaction } from '../config/db';
import { MaintenanceStatus, NotificationType, RoleName } from '../types/enums';
import { generateDocumentCode } from '../utils/codeGenerator';
import { BadRequestError, NotFoundError } from '../utils/errors';
import { roundMoney, toNum } from '../utils/response';
import { auditService } from './audit.service';
import { deleteRecord } from './deleteRecord';
import { notificationService, notificationTemplates } from './notification.service';
import { settingsService } from './settings.service';

interface PartUsage {
  sparePartId: string;
  quantityUsed: number;
  remarks?: string | null;
}

/** Deducts stock and adds the cost to a maintenance record, all in one transaction. */
async function consumeSparePart(
  findMaintenanceId: (client: DbClient) => Promise<string>,
  data: PartUsage,
  actorId: string,
) {
  const result = await withTransaction(async (client) => {
    const maintenanceId = await findMaintenanceId(client);
    const maint = await queryOne<any>('SELECT * FROM maintenance_records WHERE id = $1', [maintenanceId], client);
    if (!maint) throw new NotFoundError('Maintenance record not found');

    const part = await queryOne<any>(
      'SELECT id, part_code, name, current_stock, min_stock_level, unit_cost FROM spare_parts WHERE id = $1 FOR UPDATE',
      [data.sparePartId],
      client,
    );
    if (!part) throw new NotFoundError('Spare part not found');

    const currentStock = toNum(part.current_stock);
    if (data.quantityUsed > currentStock) {
      throw new BadRequestError(`Insufficient stock for ${part.name}. Available: ${currentStock}, requested: ${data.quantityUsed}`);
    }

    const unitCost = toNum(part.unit_cost);
    const totalCost = roundMoney(unitCost * data.quantityUsed);
    const newStock = roundMoney(currentStock - data.quantityUsed);

    const usage = await queryOne(
      `INSERT INTO spare_part_usage (maintenance_record_id, spare_part_id, quantity_used, unit_cost, total_cost, remarks)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [maintenanceId, data.sparePartId, data.quantityUsed, unitCost, totalCost, data.remarks ?? null],
      client,
    );

    await query('UPDATE spare_parts SET current_stock = $1, updated_at = NOW() WHERE id = $2', [newStock, data.sparePartId], client);

    const newPartsCost = roundMoney(toNum(maint.parts_cost) + totalCost);
    const newTotalCost = roundMoney(toNum(maint.labor_cost) + newPartsCost);
    await query(
      'UPDATE maintenance_records SET parts_cost = $1, total_repair_cost = $2, updated_at = NOW() WHERE id = $3',
      [newPartsCost, newTotalCost, maintenanceId],
      client,
    );

    await auditService.log(
      { userId: actorId, action: 'CONSUME_SPARE_PART', entityType: 'SPARE_PART', entityId: data.sparePartId, oldValues: { currentStock }, newValues: { currentStock: newStock, quantityUsed: data.quantityUsed, maintenanceId } },
      client,
    );

    return {
      usage,
      isLowStock: newStock <= toNum(part.min_stock_level),
      partMeta: { partCode: part.part_code, partName: part.name, currentStock: newStock, minStock: toNum(part.min_stock_level) },
    };
  });

  if (result.isLowStock) {
    const tpl = notificationTemplates.lowStock(result.partMeta);
    await notificationService.notifyRoles([RoleName.ADMIN, RoleName.MANAGER], {
      type: NotificationType.SPARE_PART_LOW_STOCK, title: tpl.title, message: tpl.message,
      entityType: 'SPARE_PART', entityId: data.sparePartId,
    });
  }
  return { ...result.usage, remainingStock: result.partMeta.currentStock };
}

/** The machine's open maintenance record, or a new finished one when nothing is open. */
async function maintenanceForPartUse(client: DbClient, equipmentId: string, remarks: string | null, actorId: string) {
  const equipment = await queryOne<any>('SELECT hour_meter_reading FROM equipment WHERE id = $1', [equipmentId], client);
  if (!equipment) throw new NotFoundError('Equipment not found');

  const open = await queryOne<{ id: string }>(
    `SELECT id FROM maintenance_records
     WHERE equipment_id = $1 AND status NOT IN ('COMPLETED', 'CANCELLED')
     ORDER BY reported_date DESC LIMIT 1`,
    [equipmentId],
    client,
  );
  if (open) return open.id;

  const created = await queryOne<{ id: string }>(
    `INSERT INTO maintenance_records (
       maintenance_code, equipment_id, maintenance_type, problem_description,
       reported_by_id, meter_reading_at_report, status, completion_date
     ) VALUES ($1, $2, 'PREVENTIVE', $3, $4, $5, 'COMPLETED', NOW()) RETURNING id`,
    [
      await generateDocumentCode(client, 'MNT'), equipmentId, remarks || 'Spare part replaced',
      actorId, equipment.hour_meter_reading,
    ],
    client,
  );
  return created!.id;
}

/** A finished repair puts the machine back to work. A finished service sets the next due reading. */
async function finishMaintenance(client: DbClient, equipmentId: string, type: string) {
  if (type === 'REPAIR') {
    await query(
      `UPDATE maintenance_records SET status = 'COMPLETED', completion_date = NOW(), updated_at = NOW()
       WHERE equipment_id = $1 AND status NOT IN ('COMPLETED', 'CANCELLED')`,
      [equipmentId],
      client,
    );
    await query(
      `UPDATE equipment e
       SET status = CASE
             WHEN EXISTS (SELECT 1 FROM jobs j WHERE j.equipment_id = e.id AND j.status = 'IN_PROGRESS') THEN 'IN_USE'
             WHEN EXISTS (SELECT 1 FROM booking_allocations ba WHERE ba.equipment_id = e.id AND ba.status = 'ACTIVE') THEN 'RESERVED'
             ELSE 'AVAILABLE'
           END::"EquipmentStatus",
           updated_at = NOW()
       WHERE e.id = $1 AND e.status = 'UNDER_MAINTENANCE'`,
      [equipmentId],
      client,
    );
  }
  if (type === 'PREVENTIVE') {
    await query(
      `UPDATE equipment
       SET last_service_date = NOW(), last_service_hours = hour_meter_reading,
           next_service_due_hours = CASE
             WHEN service_interval_hrs IS NULL THEN next_service_due_hours
             ELSE hour_meter_reading + service_interval_hrs
           END,
           updated_at = NOW()
       WHERE id = $1`,
      [equipmentId],
      client,
    );
  }
}

export const maintenanceService = {
  async listRecords(params: Record<string, unknown>) {
    const conds: string[] = [];
    const values: unknown[] = [];
    if (typeof params.equipmentId === 'string') { values.push(params.equipmentId); conds.push(`mr.equipment_id = $${values.length}`); }
    if (typeof params.status === 'string') { values.push(params.status); conds.push(`mr.status = $${values.length}`); }
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const res = await query(
      `SELECT mr.*,
              json_build_object('id', e.id, 'equipmentCode', e.equipment_code, 'name', e.name, 'status', e.status, 'hourMeterReading', e.hour_meter_reading) AS equipment,
              CASE WHEN u.id IS NOT NULL THEN json_build_object('id', u.id, 'fullName', u.full_name, 'username', u.username) ELSE NULL END AS "reportedBy",
              COALESCE((
                SELECT json_agg(json_build_object(
                  'id', spu.id, 'quantityUsed', spu.quantity_used, 'unitCost', spu.unit_cost,
                  'totalCost', spu.total_cost, 'partCode', sp.part_code, 'partName', sp.name, 'unit', sp.unit
                ))
                FROM spare_part_usage spu
                JOIN spare_parts sp ON sp.id = spu.spare_part_id
                WHERE spu.maintenance_record_id = mr.id
              ), '[]'::json) AS "partsUsed"
       FROM maintenance_records mr
       JOIN equipment e ON e.id = mr.equipment_id
       LEFT JOIN users u ON u.id = mr.reported_by_id
       ${where}
       ORDER BY mr.reported_date DESC`,
      values,
    );
    return res.rows;
  },

  async getServiceDueAlerts() {
    const warningHrs = await settingsService.getNumber('maintenance.service_due_warning_hours', 25);
    const res = await query<any>(
      `SELECT e.id, e.equipment_code, e.name, e.hour_meter_reading, e.next_service_due_hours,
              c.name AS category_name
       FROM equipment e
       JOIN equipment_categories c ON c.id = e.category_id
       WHERE e.is_active = true AND e.next_service_due_hours IS NOT NULL
         AND e.hour_meter_reading >= (e.next_service_due_hours - $1)
       ORDER BY (e.next_service_due_hours - e.hour_meter_reading) ASC`,
      [warningHrs],
    );
    return res.rows.map((eq) => {
      const currentHours = toNum(eq.hour_meter_reading);
      const nextServiceDueHours = toNum(eq.next_service_due_hours);
      return {
        id: eq.id,
        equipmentCode: eq.equipment_code,
        name: eq.name,
        category: eq.category_name,
        currentHours,
        nextServiceDueHours,
        remainingHours: roundMoney(nextServiceDueHours - currentHours),
        severity: currentHours >= nextServiceDueHours ? 'OVERDUE' : 'DUE_SOON',
      };
    });
  },

  async createRecord(data: any, actorId: string) {
    const eq = await queryOne<any>('SELECT * FROM equipment WHERE id = $1', [data.equipmentId]);
    if (!eq) throw new NotFoundError('Equipment not found');

    const record = await withTransaction(async (client) => {
      const code = await generateDocumentCode(client, 'MNT');
      const status = data.completed
        ? MaintenanceStatus.COMPLETED
        : data.assignedMechanic ? MaintenanceStatus.ASSIGNED : MaintenanceStatus.REPORTED;
      const laborCost = data.laborCost ?? 0;
      const created = await queryOne<any>(
        `INSERT INTO maintenance_records (
           maintenance_code, equipment_id, maintenance_type, problem_description,
           reported_by_id, assigned_mechanic, mechanic_phone, meter_reading_at_report, status,
           labor_cost, total_repair_cost, completion_date
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10,CASE WHEN $11::boolean THEN NOW() END) RETURNING *`,
        [
          code, data.equipmentId, data.maintenanceType, data.problemDescription,
          actorId, data.assignedMechanic ?? null, data.mechanicPhone ?? null,
          data.meterReadingAtReport ?? eq.hour_meter_reading, status, laborCost, Boolean(data.completed),
        ],
        client,
      );

      if (data.completed) {
        await finishMaintenance(client, data.equipmentId, data.maintenanceType);
      } else if (data.markOutOfService !== false) {
        await query(`UPDATE equipment SET status = 'UNDER_MAINTENANCE', updated_at = NOW() WHERE id = $1`, [data.equipmentId], client);
      }

      await auditService.log(
        { userId: actorId, action: 'REPORT_MAINTENANCE', entityType: 'MAINTENANCE_RECORD', entityId: created.id, newValues: { code, equipmentId: data.equipmentId, type: data.maintenanceType } },
        client,
      );
      return created;
    });

    if (data.maintenanceType === 'BREAKDOWN') {
      await notificationService.notifyRoles([RoleName.ADMIN, RoleName.MANAGER], {
        type: NotificationType.MACHINE_BREAKDOWN,
        title: `Breakdown Reported: ${eq.equipment_code}`,
        message: `${eq.name} (${eq.equipment_code}): ${data.problemDescription}`,
        entityType: 'MAINTENANCE_RECORD',
        entityId: record.id,
      });
    }
    return record;
  },

  async recordSparePartUsage(maintenanceId: string, data: PartUsage, actorId: string) {
    return consumeSparePart(async () => maintenanceId, data, actorId);
  },

  async updateRecord(id: string, data: any, actorId: string) {
    const existing = await queryOne<any>(
      `SELECT mr.*, e.hour_meter_reading, e.service_interval_hrs
       FROM maintenance_records mr JOIN equipment e ON e.id = mr.equipment_id WHERE mr.id = $1`,
      [id],
    );
    if (!existing) throw new NotFoundError('Maintenance record not found');

    const defaultInterval = await settingsService.getNumber('maintenance.default_service_interval_hours', 250);
    const laborCost = data.laborCost !== undefined ? data.laborCost : toNum(existing.labor_cost);
    const totalRepairCost = roundMoney(laborCost + toNum(existing.parts_cost));
    const isCompleting = data.status === MaintenanceStatus.COMPLETED;
    const nextDue =
      data.nextServiceDueHours !== undefined
        ? data.nextServiceDueHours
        : isCompleting
        ? roundMoney(toNum(existing.hour_meter_reading) + (existing.service_interval_hrs ? toNum(existing.service_interval_hrs) : defaultInterval))
        : existing.next_service_due_hours;

    return withTransaction(async (client) => {
      const updated = await queryOne<any>(
        `UPDATE maintenance_records
         SET assigned_mechanic = COALESCE($1, assigned_mechanic),
             mechanic_phone = COALESCE($2, mechanic_phone),
             status = COALESCE($3, status),
             resolution_notes = COALESCE($4, resolution_notes),
             labor_cost = $5,
             total_repair_cost = $6,
             completion_date = CASE WHEN $7::boolean THEN NOW() ELSE completion_date END,
             next_service_due_hours = $8,
             updated_at = NOW()
         WHERE id = $9 RETURNING *`,
        [
          data.assignedMechanic ?? null, data.mechanicPhone ?? null, data.status ?? null,
          data.resolutionNotes ?? null, laborCost, totalRepairCost, isCompleting, nextDue, id,
        ],
        client,
      );

      if (isCompleting) {
        await query(
          `UPDATE equipment
           SET status = 'AVAILABLE', last_service_date = NOW(), last_service_hours = hour_meter_reading,
               next_service_due_hours = $1, updated_at = NOW()
           WHERE id = $2`,
          [nextDue, existing.equipment_id],
          client,
        );
      }

      await auditService.log(
        { userId: actorId, action: 'UPDATE_MAINTENANCE', entityType: 'MAINTENANCE_RECORD', entityId: id, oldValues: { status: existing.status }, newValues: { status: updated.status, totalRepairCost } },
        client,
      );
      return updated;
    });
  },
};

export const inventoryService = {
  async listSpareParts(lowStockOnly = false, search = '') {
    const res = await query<any>(
      `SELECT * FROM spare_parts
       WHERE is_active = true AND (name ILIKE $1 OR category ILIKE $1 OR part_code ILIKE $1)
       ORDER BY name ASC`,
      [`%${search.trim()}%`],
    );
    const enriched = res.rows.map((p) => ({
      ...p,
      isLowStock: toNum(p.current_stock) <= toNum(p.min_stock_level),
    }));
    return lowStockOnly ? enriched.filter((p) => p.isLowStock) : enriched;
  },

  async createSparePart(data: any) {
    return withTransaction(async (client) =>
      queryOne(
        `INSERT INTO spare_parts (part_code, name, category, unit, current_stock, min_stock_level, unit_cost, supplier_name, storage_location)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
        [
          data.partCode ?? (await generateDocumentCode(client, 'SPR')), data.name, data.category ?? null,
          data.unit ?? 'PCS', data.currentStock ?? 0, data.minStockLevel ?? 2, data.unitCost ?? 0,
          data.supplierName ?? null, data.storageLocation ?? null,
        ],
        client,
      ),
    );
  },

  async updateSparePart(id: string, data: any, actorId: string) {
    const existing = await queryOne<any>('SELECT * FROM spare_parts WHERE id = $1', [id]);
    if (!existing) throw new NotFoundError('Spare part not found');

    const updated = await queryOne<any>(
      `UPDATE spare_parts
       SET name = COALESCE($1, name), category = $2, unit = COALESCE($3, unit),
           current_stock = COALESCE($4, current_stock), min_stock_level = COALESCE($5, min_stock_level),
           unit_cost = COALESCE($6, unit_cost), updated_at = NOW()
       WHERE id = $7 RETURNING *`,
      [
        data.name ?? null, data.category === undefined ? existing.category : data.category, data.unit ?? null,
        data.currentStock ?? null, data.minStockLevel ?? null, data.unitCost ?? null, id,
      ],
    );
    const summary = (p: any) => ({ name: p.name, currentStock: toNum(p.current_stock), unitCost: toNum(p.unit_cost) });
    await auditService.log({
      userId: actorId, action: 'UPDATE_SPARE_PART', entityType: 'SPARE_PART', entityId: id,
      oldValues: summary(existing), newValues: summary(updated),
    });
    return updated;
  },

  async listUsage() {
    const res = await query(
      `SELECT su.id, su.spare_part_id, su.quantity_used::float AS quantity_used, su.used_at, su.remarks AS notes,
              sp.name AS part_name, sp.unit, mr.equipment_id, e.name AS equipment_name
       FROM spare_part_usage su
       JOIN spare_parts sp ON sp.id = su.spare_part_id
       JOIN maintenance_records mr ON mr.id = su.maintenance_record_id
       JOIN equipment e ON e.id = mr.equipment_id
       ORDER BY su.used_at DESC`,
    );
    return res.rows;
  },

  async usePartOnEquipment(
    sparePartId: string,
    data: { equipmentId: string; quantityUsed: number; remarks?: string | null },
    actorId: string,
  ) {
    return consumeSparePart(
      (client) => maintenanceForPartUse(client, data.equipmentId, data.remarks ?? null, actorId),
      { sparePartId, quantityUsed: data.quantityUsed, remarks: data.remarks },
      actorId,
    );
  },

  async deleteSparePart(id: string, actorId: string) {
    return deleteRecord(id, actorId, {
      table: 'spare_parts', entityType: 'SPARE_PART', label: 'Spare part', nameColumn: 'name',
      links: [['spare_part_usage', 'spare_part_id', 'usage record(s)']],
    });
  },

  async adjustStock(id: string, delta: number, unitCost: number | undefined, reason: string, actorId: string) {
    return withTransaction(async (client) => {
      const part = await queryOne<any>('SELECT * FROM spare_parts WHERE id = $1 FOR UPDATE', [id], client);
      if (!part) throw new NotFoundError('Spare part not found');
      const nextStock = roundMoney(toNum(part.current_stock) + delta);
      if (nextStock < 0) {
        throw new BadRequestError(`Stock cannot go below zero (current: ${toNum(part.current_stock)}, delta: ${delta})`);
      }

      const updated = await queryOne<any>(
        `UPDATE spare_parts SET current_stock = $1, unit_cost = COALESCE($2, unit_cost), updated_at = NOW()
         WHERE id = $3 RETURNING *`,
        [nextStock, unitCost ?? null, id],
        client,
      );

      await auditService.log(
        { userId: actorId, action: 'ADJUST_SPARE_PART_STOCK', entityType: 'SPARE_PART', entityId: id, oldValues: { currentStock: toNum(part.current_stock) }, newValues: { currentStock: nextStock, delta }, reason },
        client,
      );
      return { ...updated, isLowStock: nextStock <= toNum(updated.min_stock_level) };
    });
  },
};
