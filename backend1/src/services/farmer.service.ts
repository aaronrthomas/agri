import { query, queryOne, withTransaction } from '../config/db';
import { AreaUnit, CropType, FarmerStatus } from '../types/enums';
import { convertAreaToAcres } from '../utils/area';
import { generateDocumentCode } from '../utils/codeGenerator';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/errors';
import { parsePagination, toNum } from '../utils/response';
import { auditService } from './audit.service';

export const farmerService = {
  async listVillages() {
    const res = await query(
      `SELECT id, name, district, state, pin_code AS "pinCode",
              bigha_to_acre_factor AS "bighaToAcreFactor", default_travel_mins AS "defaultTravelMins",
              is_active AS "isActive", created_at AS "createdAt", updated_at AS "updatedAt"
       FROM villages ORDER BY district ASC, name ASC`,
    );
    return res.rows;
  },

  async createVillage(data: any, actorId?: string) {
    const village = await queryOne<any>(
      `INSERT INTO villages (name, district, state, pin_code, bigha_to_acre_factor, default_travel_mins)
       VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING id, name, district, state, pin_code AS "pinCode",
                 bigha_to_acre_factor AS "bighaToAcreFactor", default_travel_mins AS "defaultTravelMins",
                 is_active AS "isActive"`,
      [data.name, data.district, data.state ?? 'Madhya Pradesh', data.pinCode ?? null, data.bighaToAcreFactor, data.defaultTravelMins ?? 20],
    );
    await auditService.log({
      userId: actorId,
      action: 'CREATE_VILLAGE',
      entityType: 'VILLAGE',
      entityId: village?.id,
      newValues: { name: village?.name, bighaToAcreFactor: toNum(village?.bighaToAcreFactor) },
    });
    return village;
  },

  async updateVillage(id: string, data: any, actorId?: string) {
    const existing = await queryOne<any>('SELECT * FROM villages WHERE id = $1', [id]);
    if (!existing) throw new NotFoundError('Village not found');
    const updated = await queryOne<any>(
      `UPDATE villages
       SET name = COALESCE($1, name),
           district = COALESCE($2, district),
           state = COALESCE($3, state),
           pin_code = COALESCE($4, pin_code),
           bigha_to_acre_factor = COALESCE($5, bigha_to_acre_factor),
           default_travel_mins = COALESCE($6, default_travel_mins),
           is_active = COALESCE($7, is_active),
           updated_at = NOW()
       WHERE id = $8
       RETURNING id, name, district, state, pin_code AS "pinCode",
                 bigha_to_acre_factor AS "bighaToAcreFactor", default_travel_mins AS "defaultTravelMins",
                 is_active AS "isActive"`,
      [data.name ?? null, data.district ?? null, data.state ?? null, data.pinCode ?? null, data.bighaToAcreFactor ?? null, data.defaultTravelMins ?? null, data.isActive ?? null, id],
    );
    await auditService.log({
      userId: actorId,
      action: 'UPDATE_VILLAGE',
      entityType: 'VILLAGE',
      entityId: id,
      oldValues: { bighaToAcreFactor: toNum(existing.bigha_to_acre_factor) },
      newValues: { bighaToAcreFactor: toNum(updated?.bighaToAcreFactor) },
    });
    return updated;
  },

  async upsertTravelTime(data: {
    fromVillageId: string;
    toVillageId: string;
    estimatedMinutes: number;
    distanceKm?: number | null;
    symmetric?: boolean;
  }) {
    if (data.fromVillageId === data.toVillageId) {
      throw new BadRequestError('Source and destination villages must be different');
    }
    return withTransaction(async (client) => {
      const primary = await queryOne(
        `INSERT INTO village_travel_times (from_village_id, to_village_id, estimated_minutes, distance_km)
         VALUES ($1,$2,$3,$4)
         ON CONFLICT (from_village_id, to_village_id) DO UPDATE
           SET estimated_minutes = EXCLUDED.estimated_minutes, distance_km = EXCLUDED.distance_km, updated_at = NOW()
         RETURNING id, from_village_id AS "fromVillageId", to_village_id AS "toVillageId",
                   estimated_minutes AS "estimatedMinutes", distance_km AS "distanceKm"`,
        [data.fromVillageId, data.toVillageId, data.estimatedMinutes, data.distanceKm ?? null],
        client,
      );
      if (data.symmetric !== false) {
        await query(
          `INSERT INTO village_travel_times (from_village_id, to_village_id, estimated_minutes, distance_km)
           VALUES ($1,$2,$3,$4)
           ON CONFLICT (from_village_id, to_village_id) DO UPDATE
             SET estimated_minutes = EXCLUDED.estimated_minutes, distance_km = EXCLUDED.distance_km, updated_at = NOW()`,
          [data.toVillageId, data.fromVillageId, data.estimatedMinutes, data.distanceKm ?? null],
          client,
        );
      }
      return primary;
    });
  },

  async listTravelTimes() {
    const res = await query(
      `SELECT t.id, t.estimated_minutes AS "estimatedMinutes", t.distance_km AS "distanceKm",
              json_build_object('id', fv.id, 'name', fv.name, 'district', fv.district) AS "fromVillage",
              json_build_object('id', tv.id, 'name', tv.name, 'district', tv.district) AS "toVillage"
       FROM village_travel_times t
       JOIN villages fv ON fv.id = t.from_village_id
       JOIN villages tv ON tv.id = t.to_village_id
       ORDER BY fv.name, tv.name`,
    );
    return res.rows;
  },

  async listFarmerGroups() {
    const res = await query(
      `SELECT g.id, g.code, g.name, g.description, g.contact_person AS "contactPerson",
              g.contact_mobile AS "contactMobile", g.priority_weight AS "priorityWeight",
              g.is_active AS "isActive",
              (SELECT COUNT(*)::int FROM farmers f WHERE f.farmer_group_id = g.id) AS "farmerCount",
              (SELECT COUNT(*)::int FROM rate_cards rc WHERE rc.farmer_group_id = g.id) AS "rateCardCount"
       FROM farmer_groups g ORDER BY g.name ASC`,
    );
    return res.rows;
  },

  async createFarmerGroup(data: any) {
    return queryOne(
      `INSERT INTO farmer_groups (code, name, description, contact_person, contact_mobile, priority_weight)
       VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING id, code, name, description, contact_person AS "contactPerson",
                 contact_mobile AS "contactMobile", priority_weight AS "priorityWeight", is_active AS "isActive"`,
      [data.code, data.name, data.description ?? null, data.contactPerson ?? null, data.contactMobile ?? null, data.priorityWeight ?? 0],
    );
  },

  async listFarmers(params: Record<string, unknown>) {
    const { page, limit, skip } = parsePagination(params);
    const conditions: string[] = [];
    const values: unknown[] = [];

    if (typeof params.villageId === 'string') {
      values.push(params.villageId);
      conditions.push(`f.village_id = $${values.length}`);
    }
    if (typeof params.farmerGroupId === 'string') {
      values.push(params.farmerGroupId);
      conditions.push(`f.farmer_group_id = $${values.length}`);
    }
    if (typeof params.status === 'string') {
      values.push(params.status as FarmerStatus);
      conditions.push(`f.status = $${values.length}`);
    }
    if (params.hasDues === 'true') {
      conditions.push('f.outstanding_balance > 0');
    }
    if (typeof params.search === 'string' && params.search.trim()) {
      values.push(`%${params.search.trim()}%`);
      const idx = values.length;
      conditions.push(
        `(f.full_name ILIKE $${idx} OR f.mobile_number ILIKE $${idx} OR f.farmer_code ILIKE $${idx} OR v.name ILIKE $${idx})`,
      );
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const countRes = await query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM farmers f JOIN villages v ON v.id = f.village_id ${where}`,
      values,
    );
    const total = Number(countRes.rows[0]?.count ?? 0);

    values.push(limit, skip);
    const res = await query(
      `SELECT f.id, f.farmer_code AS "farmerCode", f.full_name AS "fullName", f.mobile_number AS "mobileNumber",
              f.address, f.preferred_language AS "preferredLanguage", f.registration_date AS "registrationDate",
              f.status, f.outstanding_balance AS "outstandingBalance", f.notes,
              json_build_object('id', v.id, 'name', v.name, 'district', v.district, 'bighaToAcreFactor', v.bigha_to_acre_factor) AS village,
              CASE WHEN g.id IS NOT NULL THEN json_build_object('id', g.id, 'code', g.code, 'name', g.name) ELSE NULL END AS "farmerGroup",
              (SELECT COUNT(*)::int FROM fields fld WHERE fld.farmer_id = f.id) AS "fieldsCount",
              (SELECT COUNT(*)::int FROM bookings b WHERE b.farmer_id = f.id) AS "bookingsCount"
       FROM farmers f
       JOIN villages v ON v.id = f.village_id
       LEFT JOIN farmer_groups g ON g.id = f.farmer_group_id
       ${where}
       ORDER BY f.created_at DESC
       LIMIT $${values.length - 1} OFFSET $${values.length}`,
      values,
    );

    return { items: res.rows, total, page, limit };
  },

  async getFarmerById(id: string) {
    const farmer = await queryOne<any>(
      `SELECT f.id, f.farmer_code AS "farmerCode", f.full_name AS "fullName", f.mobile_number AS "mobileNumber",
              f.address, f.preferred_language AS "preferredLanguage", f.registration_date AS "registrationDate",
              f.status, f.outstanding_balance AS "outstandingBalance", f.notes,
              json_build_object('id', v.id, 'name', v.name, 'district', v.district, 'bighaToAcreFactor', v.bigha_to_acre_factor) AS village,
              CASE WHEN g.id IS NOT NULL THEN json_build_object('id', g.id, 'code', g.code, 'name', g.name) ELSE NULL END AS "farmerGroup"
       FROM farmers f
       JOIN villages v ON v.id = f.village_id
       LEFT JOIN farmer_groups g ON g.id = f.farmer_group_id
       WHERE f.id = $1`,
      [id],
    );
    if (!farmer) throw new NotFoundError('Farmer not found');

    const fieldsRes = await query(
      `SELECT fld.id, fld.field_code AS "fieldCode", fld.name, fld.area_acres AS "areaAcres",
              fld.original_input_value AS "originalInputValue", fld.original_input_unit AS "originalInputUnit",
              fld.conversion_factor_used AS "conversionFactorUsed", fld.crop_type AS "cropType",
              fld.location_notes AS "locationNotes", v.name AS "villageName"
       FROM fields fld
       JOIN villages v ON v.id = fld.village_id
       WHERE fld.farmer_id = $1 ORDER BY fld.created_at DESC`,
      [id],
    );
    return { ...farmer, fields: fieldsRes.rows };
  },

  async createFarmer(data: any, actorId?: string) {
    const village = await queryOne('SELECT id FROM villages WHERE id = $1', [data.villageId]);
    if (!village) throw new NotFoundError('Selected village not found');
    if (data.farmerGroupId) {
      const grp = await queryOne('SELECT id FROM farmer_groups WHERE id = $1', [data.farmerGroupId]);
      if (!grp) throw new NotFoundError('Selected farmer group not found');
    }

    const farmer = await withTransaction(async (client) => {
      const farmerCode = await generateDocumentCode(client, 'FRM');
      return queryOne<any>(
        `INSERT INTO farmers (farmer_code, full_name, mobile_number, village_id, address, farmer_group_id, preferred_language, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         RETURNING id, farmer_code AS "farmerCode", full_name AS "fullName", mobile_number AS "mobileNumber",
                   village_id AS "villageId", address, farmer_group_id AS "farmerGroupId",
                   preferred_language AS "preferredLanguage", status, outstanding_balance AS "outstandingBalance",
                   registration_date AS "registrationDate"`,
        [farmerCode, data.fullName, data.mobileNumber, data.villageId, data.address ?? null, data.farmerGroupId ?? null, data.preferredLanguage ?? 'HI', data.notes ?? null],
        client,
      );
    });

    await auditService.log({
      userId: actorId,
      action: 'CREATE_FARMER',
      entityType: 'FARMER',
      entityId: farmer?.id,
      newValues: { farmerCode: farmer?.farmerCode, fullName: farmer?.fullName },
    });
    return farmer;
  },

  async updateFarmer(id: string, data: any, actorId?: string) {
    const existing = await queryOne<any>('SELECT * FROM farmers WHERE id = $1', [id]);
    if (!existing) throw new NotFoundError('Farmer not found');

    const updated = await queryOne<any>(
      `UPDATE farmers
       SET full_name = COALESCE($1, full_name),
           mobile_number = COALESCE($2, mobile_number),
           village_id = COALESCE($3, village_id),
           address = COALESCE($4, address),
           farmer_group_id = CASE WHEN $5::boolean THEN $6 ELSE farmer_group_id END,
           preferred_language = COALESCE($7, preferred_language),
           status = COALESCE($8, status),
           notes = COALESCE($9, notes),
           updated_at = NOW()
       WHERE id = $10
       RETURNING id, farmer_code AS "farmerCode", full_name AS "fullName", mobile_number AS "mobileNumber",
                 village_id AS "villageId", farmer_group_id AS "farmerGroupId", status,
                 preferred_language AS "preferredLanguage", outstanding_balance AS "outstandingBalance"`,
      [
        data.fullName ?? null, data.mobileNumber ?? null, data.villageId ?? null, data.address ?? null,
        data.farmerGroupId !== undefined, data.farmerGroupId ?? null,
        data.preferredLanguage ?? null, data.status ?? null, data.notes ?? null, id,
      ],
    );

    await auditService.log({
      userId: actorId,
      action: 'UPDATE_FARMER',
      entityType: 'FARMER',
      entityId: id,
      oldValues: { status: existing.status, farmerGroupId: existing.farmer_group_id },
      newValues: { status: updated?.status, farmerGroupId: updated?.farmerGroupId },
    });
    return updated;
  },

  async deleteFarmer(id: string, actorId?: string) {
    const existing = await queryOne<any>('SELECT * FROM farmers WHERE id = $1', [id]);
    if (!existing) throw new NotFoundError('Farmer not found');

    const [fields, bookings, toolRentals, invoices, payments, subsidies] = await Promise.all([
      queryOne<{ c: string }>('SELECT COUNT(*)::text AS c FROM fields WHERE farmer_id = $1', [id]),
      queryOne<{ c: string }>('SELECT COUNT(*)::text AS c FROM bookings WHERE farmer_id = $1', [id]),
      queryOne<{ c: string }>('SELECT COUNT(*)::text AS c FROM tool_rentals WHERE farmer_id = $1', [id]),
      queryOne<{ c: string }>('SELECT COUNT(*)::text AS c FROM invoices WHERE farmer_id = $1', [id]),
      queryOne<{ c: string }>('SELECT COUNT(*)::text AS c FROM payments WHERE farmer_id = $1', [id]),
      queryOne<{ c: string }>('SELECT COUNT(*)::text AS c FROM subsidy_claims WHERE farmer_id = $1', [id]),
    ]);

    const linked: string[] = [];
    if (Number(fields?.c) > 0) linked.push(`${fields!.c} field(s)`);
    if (Number(bookings?.c) > 0) linked.push(`${bookings!.c} booking(s)`);
    if (Number(toolRentals?.c) > 0) linked.push(`${toolRentals!.c} tool rental(s)`);
    if (Number(invoices?.c) > 0) linked.push(`${invoices!.c} invoice(s)`);
    if (Number(payments?.c) > 0) linked.push(`${payments!.c} payment(s)`);
    if (Number(subsidies?.c) > 0) linked.push(`${subsidies!.c} subsidy claim(s)`);

    if (linked.length > 0) {
      throw new ConflictError(
        `Cannot delete farmer "${existing.full_name}" because they have linked records: ${linked.join(', ')}.`,
      );
    }

    await query('DELETE FROM farmers WHERE id = $1', [id]);

    await auditService.log({
      userId: actorId,
      action: 'DELETE_FARMER',
      entityType: 'FARMER',
      entityId: id,
      oldValues: { farmerCode: existing.farmer_code, fullName: existing.full_name },
    });

    return { deleted: true, id };
  },

  async getFarmerHistory(id: string) {
    const farmer = await queryOne(
      'SELECT id, farmer_code AS "farmerCode", full_name AS "fullName", outstanding_balance AS "outstandingBalance" FROM farmers WHERE id = $1',
      [id],
    );
    if (!farmer) throw new NotFoundError('Farmer not found');

    const [bookings, toolRentals, invoices, payments] = await Promise.all([
      query(
        `SELECT b.*, rs.name AS "serviceName", fld.name AS "fieldName"
         FROM bookings b
         JOIN rental_services rs ON rs.id = b.rental_service_id
         JOIN fields fld ON fld.id = b.field_id
         WHERE b.farmer_id = $1 ORDER BY b.created_at DESC`,
        [id],
      ),
      query(
        `SELECT tr.*, e.equipment_code AS "equipmentCode", e.name AS "equipmentName"
         FROM tool_rentals tr JOIN equipment e ON e.id = tr.equipment_id
         WHERE tr.farmer_id = $1 ORDER BY tr.issue_date DESC`,
        [id],
      ),
      query('SELECT * FROM invoices WHERE farmer_id = $1 ORDER BY invoice_date DESC', [id]),
      query('SELECT * FROM payments WHERE farmer_id = $1 ORDER BY payment_date DESC', [id]),
    ]);

    return { farmer, bookings: bookings.rows, toolRentals: toolRentals.rows, invoices: invoices.rows, payments: payments.rows };
  },

  async getFarmerLedger(id: string) {
    const farmer = await queryOne(
      'SELECT id, farmer_code AS "farmerCode", full_name AS "fullName", outstanding_balance AS "outstandingBalance" FROM farmers WHERE id = $1',
      [id],
    );
    if (!farmer) throw new NotFoundError('Farmer not found');
    const entries = await query(
      'SELECT * FROM farmer_ledger WHERE farmer_id = $1 ORDER BY entry_date DESC, created_at DESC',
      [id],
    );
    return { farmer, entries: entries.rows };
  },

  async listFields(params: Record<string, unknown>) {
    const conds: string[] = [];
    const values: unknown[] = [];
    if (typeof params.farmerId === 'string') { values.push(params.farmerId); conds.push(`fld.farmer_id = $${values.length}`); }
    if (typeof params.villageId === 'string') { values.push(params.villageId); conds.push(`fld.village_id = $${values.length}`); }
    if (typeof params.cropType === 'string') { values.push(params.cropType as CropType); conds.push(`fld.crop_type = $${values.length}`); }
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const res = await query(
      `SELECT fld.id, fld.field_code AS "fieldCode", fld.name, fld.area_acres AS "areaAcres",
              fld.original_input_value AS "originalInputValue", fld.original_input_unit AS "originalInputUnit",
              fld.conversion_factor_used AS "conversionFactorUsed", fld.crop_type AS "cropType",
              fld.location_notes AS "locationNotes", fld.latitude, fld.longitude,
              json_build_object('id', f.id, 'farmerCode', f.farmer_code, 'fullName', f.full_name) AS farmer,
              json_build_object('id', v.id, 'name', v.name, 'district', v.district, 'bighaToAcreFactor', v.bigha_to_acre_factor) AS village
       FROM fields fld
       JOIN farmers f ON f.id = fld.farmer_id
       JOIN villages v ON v.id = fld.village_id
       ${where}
       ORDER BY fld.created_at DESC`,
      values,
    );
    return res.rows;
  },

  async getFieldById(id: string) {
    const field = await queryOne(
      `SELECT fld.*, f.farmer_code AS "farmerCode", f.full_name AS "farmerName",
              v.name AS "villageName", v.bigha_to_acre_factor AS "bighaToAcreFactor"
       FROM fields fld
       JOIN farmers f ON f.id = fld.farmer_id
       JOIN villages v ON v.id = fld.village_id
       WHERE fld.id = $1`,
      [id],
    );
    if (!field) throw new NotFoundError('Field not found');
    return field;
  },

  async createField(data: {
    farmerId: string;
    villageId: string;
    name: string;
    areaValue: number;
    areaUnit: AreaUnit;
    customBighaToAcreFactor?: number;
    cropType: CropType;
    locationNotes?: string | null;
    latitude?: number | null;
    longitude?: number | null;
  }) {
    const [farmer, village] = await Promise.all([
      queryOne('SELECT id FROM farmers WHERE id = $1', [data.farmerId]),
      queryOne<{ id: string; bigha_to_acre_factor: string }>('SELECT id, bigha_to_acre_factor FROM villages WHERE id = $1', [data.villageId]),
    ]);
    if (!farmer) throw new NotFoundError('Farmer not found');
    if (!village) throw new NotFoundError('Village not found');

    const factor = data.areaUnit === AreaUnit.BIGHA
      ? data.customBighaToAcreFactor ?? toNum(village.bigha_to_acre_factor)
      : null;
    const converted = convertAreaToAcres(data.areaValue, data.areaUnit, factor);

    return withTransaction(async (client) => {
      const fieldCode = await generateDocumentCode(client, 'FLD');
      return queryOne(
        `INSERT INTO fields (
           field_code, farmer_id, village_id, name, area_acres, original_input_value,
           original_input_unit, conversion_factor_used, crop_type, location_notes, latitude, longitude
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
         RETURNING id, field_code AS "fieldCode", farmer_id AS "farmerId", village_id AS "villageId",
                   name, area_acres AS "areaAcres", original_input_value AS "originalInputValue",
                   original_input_unit AS "originalInputUnit", conversion_factor_used AS "conversionFactorUsed",
                   crop_type AS "cropType", location_notes AS "locationNotes"`,
        [
          fieldCode, data.farmerId, data.villageId, data.name,
          converted.areaAcres, converted.originalInputValue, converted.originalInputUnit,
          converted.conversionFactorUsed, data.cropType, data.locationNotes ?? null,
          data.latitude ?? null, data.longitude ?? null,
        ],
        client,
      );
    });
  },

  async updateField(id: string, data: any) {
    const existing = await queryOne<any>(
      `SELECT fld.*, v.bigha_to_acre_factor FROM fields fld JOIN villages v ON v.id = fld.village_id WHERE fld.id = $1`,
      [id],
    );
    if (!existing) throw new NotFoundError('Field not found');

    let villageFactor = toNum(existing.bigha_to_acre_factor);
    if (data.villageId) {
      const v = await queryOne<{ bigha_to_acre_factor: string }>('SELECT bigha_to_acre_factor FROM villages WHERE id = $1', [data.villageId]);
      if (!v) throw new NotFoundError('Village not found');
      villageFactor = toNum(v.bigha_to_acre_factor);
    }

    let areaCols = {
      areaAcres: toNum(existing.area_acres),
      originalInputValue: toNum(existing.original_input_value),
      originalInputUnit: existing.original_input_unit as AreaUnit,
      conversionFactorUsed: existing.conversion_factor_used !== null ? toNum(existing.conversion_factor_used) : null,
    };

    if (data.areaValue !== undefined) {
      const unit: AreaUnit = data.areaUnit ?? existing.original_input_unit;
      const factor = unit === AreaUnit.BIGHA ? data.customBighaToAcreFactor ?? villageFactor : null;
      areaCols = convertAreaToAcres(data.areaValue, unit, factor);
    }

    return queryOne(
      `UPDATE fields
       SET village_id = COALESCE($1, village_id),
           name = COALESCE($2, name),
           crop_type = COALESCE($3, crop_type),
           location_notes = COALESCE($4, location_notes),
           area_acres = $5,
           original_input_value = $6,
           original_input_unit = $7,
           conversion_factor_used = $8,
           updated_at = NOW()
       WHERE id = $9
       RETURNING id, field_code AS "fieldCode", name, area_acres AS "areaAcres",
                 original_input_value AS "originalInputValue", original_input_unit AS "originalInputUnit",
                 conversion_factor_used AS "conversionFactorUsed", crop_type AS "cropType"`,
      [
        data.villageId ?? null, data.name ?? null, data.cropType ?? null, data.locationNotes ?? null,
        areaCols.areaAcres, areaCols.originalInputValue, areaCols.originalInputUnit, areaCols.conversionFactorUsed, id,
      ],
    );
  },

  async deleteField(id: string) {
    const res = await queryOne('DELETE FROM fields WHERE id = $1 RETURNING id', [id]);
    if (!res) throw new NotFoundError('Field not found');
    return res;
  },
};
