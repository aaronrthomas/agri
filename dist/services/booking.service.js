"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.bookingService = void 0;
exports.computeFairPriorityScore = computeFairPriorityScore;
const db_1 = require("../config/db");
const enums_1 = require("../types/enums");
const codeGenerator_1 = require("../utils/codeGenerator");
const date_1 = require("../utils/date");
const errors_1 = require("../utils/errors");
const response_1 = require("../utils/response");
const audit_service_1 = require("./audit.service");
const notification_service_1 = require("./notification.service");
const settings_service_1 = require("./settings.service");
function computeFairPriorityScore(params) {
    const waitingBoost = Math.min(30, Math.max(0, params.waitingDays) * params.waitingPointsPerDay);
    const smallBonus = params.fieldAreaAcres <= 3 ? params.smallFarmerBonus : 0;
    return Math.round((params.baseScore + waitingBoost + smallBonus + params.groupPriorityWeight) * 100) / 100;
}
exports.bookingService = {
    async listServices() {
        const res = await (0, db_1.query)(`SELECT rs.id, rs.code, rs.name, rs.description, rs.billing_unit AS "billingUnit",
              rs.tax_applicable AS "taxApplicable", rs.tax_rate_percent AS "taxRatePercent",
              json_build_object('id', c.id, 'code', c.code, 'name', c.name, 'isSmallTool', c.is_small_tool) AS "equipmentCategory",
              COALESCE((
                SELECT json_agg(json_build_object(
                  'id', rc.id, 'billingUnit', rc.billing_unit, 'rateAmount', rc.rate_amount,
                  'depositAmount', rc.deposit_amount, 'farmerGroupId', rc.farmer_group_id, 'notes', rc.notes
                ))
                FROM rate_cards rc WHERE rc.rental_service_id = rs.id AND rc.is_active = true
              ), '[]'::json) AS "rateCards"
       FROM rental_services rs
       JOIN equipment_categories c ON c.id = rs.equipment_category_id
       WHERE rs.is_active = true ORDER BY rs.name ASC`);
        return res.rows;
    },
    async listRateCards(rentalServiceId) {
        const vals = [];
        const where = rentalServiceId ? (vals.push(rentalServiceId), 'WHERE rc.rental_service_id = $1') : '';
        const res = await (0, db_1.query)(`SELECT rc.*, rs.code AS "serviceCode", rs.name AS "serviceName",
              fg.code AS "groupCode", fg.name AS "groupName"
       FROM rate_cards rc
       JOIN rental_services rs ON rs.id = rc.rental_service_id
       LEFT JOIN farmer_groups fg ON fg.id = rc.farmer_group_id
       ${where}
       ORDER BY rc.is_active DESC, rc.created_at DESC`, vals);
        return res.rows;
    },
    async createRateCard(data, actorId) {
        const rc = await (0, db_1.queryOne)(`INSERT INTO rate_cards (rental_service_id, farmer_group_id, billing_unit, rate_amount, deposit_amount, effective_from, effective_to, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       RETURNING *`, [
            data.rentalServiceId, data.farmerGroupId ?? null, data.billingUnit,
            data.rateAmount, data.depositAmount ?? 0,
            data.effectiveFrom ? new Date(data.effectiveFrom) : new Date(),
            data.effectiveTo ? new Date(data.effectiveTo) : null,
            data.notes ?? null,
        ]);
        await audit_service_1.auditService.log({
            userId: actorId, action: 'CREATE_RATE_CARD', entityType: 'RATE_CARD', entityId: rc?.id,
            newValues: { rateAmount: (0, response_1.toNum)(rc?.rate_amount), farmerGroupId: rc?.farmer_group_id },
        });
        return rc;
    },
    async resolveRate(rentalServiceId, farmerGroupId) {
        if (farmerGroupId) {
            const grp = await (0, db_1.queryOne)(`SELECT rate_amount, billing_unit FROM rate_cards
         WHERE rental_service_id = $1 AND farmer_group_id = $2 AND is_active = true
           AND effective_from <= NOW() AND (effective_to IS NULL OR effective_to >= NOW())
         ORDER BY effective_from DESC LIMIT 1`, [rentalServiceId, farmerGroupId]);
            if (grp) {
                return { rate: (0, response_1.toNum)(grp.rate_amount), billingUnit: grp.billing_unit, source: 'GROUP_NEGOTIATED_RATE' };
            }
        }
        const def = await (0, db_1.queryOne)(`SELECT rate_amount, billing_unit FROM rate_cards
       WHERE rental_service_id = $1 AND farmer_group_id IS NULL AND is_active = true
         AND effective_from <= NOW() AND (effective_to IS NULL OR effective_to >= NOW())
       ORDER BY effective_from DESC LIMIT 1`, [rentalServiceId]);
        if (!def)
            throw new errors_1.BadRequestError('No active rate card configured for this rental service');
        return { rate: (0, response_1.toNum)(def.rate_amount), billingUnit: def.billing_unit, source: 'DEFAULT_RATE_CARD' };
    },
    async createBooking(data, actorId) {
        const [farmer, field, service] = await Promise.all([
            (0, db_1.queryOne)(`SELECT f.*, fg.priority_weight AS group_priority_weight
         FROM farmers f LEFT JOIN farmer_groups fg ON fg.id = f.farmer_group_id
         WHERE f.id = $1`, [data.farmerId]),
            (0, db_1.queryOne)('SELECT * FROM fields WHERE id = $1', [data.fieldId]),
            (0, db_1.queryOne)('SELECT * FROM rental_services WHERE id = $1 AND is_active = true', [data.rentalServiceId]),
        ]);
        if (!farmer)
            throw new errors_1.NotFoundError('Farmer not found');
        if (!field)
            throw new errors_1.NotFoundError('Field not found');
        if (field.farmer_id !== farmer.id)
            throw new errors_1.BadRequestError('Selected field does not belong to the specified farmer');
        if (!service)
            throw new errors_1.NotFoundError('Rental service not found or inactive');
        const resolved = await this.resolveRate(service.id, farmer.farmer_group_id);
        const agreedRate = data.agreedRateOverride !== undefined ? data.agreedRateOverride : resolved.rate;
        const rateSource = data.agreedRateOverride !== undefined ? 'MANUAL_OVERRIDE' : resolved.source;
        const startTime = new Date(data.preferredStartTime);
        const endTime = new Date(startTime.getTime() + data.estimatedDurationMins * 60000);
        const reqDate = new Date(data.requiredDate);
        const [baseScore, waitingPerDay, smallFarmerBonus] = await Promise.all([
            settings_service_1.settingsService.getNumber('booking.priority_base_score', 50),
            settings_service_1.settingsService.getNumber('booking.priority_waiting_points_per_day', 2),
            settings_service_1.settingsService.getNumber('booking.priority_small_farmer_bonus', 10),
        ]);
        const priorityScore = computeFairPriorityScore({
            baseScore, waitingDays: 0, waitingPointsPerDay: waitingPerDay,
            fieldAreaAcres: (0, response_1.toNum)(field.area_acres), smallFarmerBonus,
            groupPriorityWeight: farmer.group_priority_weight ?? 0,
        });
        const booking = await (0, db_1.withTransaction)(async (client) => {
            const bookingCode = await (0, codeGenerator_1.generateDocumentCode)(client, 'BKG');
            return (0, db_1.queryOne)(`INSERT INTO bookings (
           booking_code, farmer_id, field_id, village_id, rental_service_id,
           requested_equipment_id, preferred_operator_id, required_date, preferred_start_time,
           estimated_duration_mins, preferred_end_time, field_area_acres, crop_type, season,
           billing_unit, agreed_rate, rate_source, status, priority_score, special_instructions, created_by_id
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,'PENDING',$18,$19,$20)
         RETURNING id, booking_code AS "bookingCode", farmer_id AS "farmerId", field_id AS "fieldId",
                   village_id AS "villageId", rental_service_id AS "rentalServiceId",
                   required_date AS "requiredDate", preferred_start_time AS "preferredStartTime",
                   preferred_end_time AS "preferredEndTime", field_area_acres AS "fieldAreaAcres",
                   billing_unit AS "billingUnit", agreed_rate AS "agreedRate", rate_source AS "rateSource",
                   status, priority_score AS "priorityScore"`, [
                bookingCode, farmer.id, field.id, field.village_id, service.id,
                data.requestedEquipmentId ?? null, data.preferredOperatorId ?? null,
                reqDate, startTime, data.estimatedDurationMins, endTime,
                field.area_acres, data.cropType ?? field.crop_type,
                data.season ?? (0, date_1.getSeasonFromDate)(reqDate),
                resolved.billingUnit, agreedRate, rateSource, priorityScore,
                data.specialInstructions ?? null, actorId,
            ], client);
        });
        await audit_service_1.auditService.log({
            userId: actorId, action: 'CREATE_BOOKING', entityType: 'BOOKING', entityId: booking.id,
            newValues: { bookingCode: booking.bookingCode, agreedRate, rateSource, priorityScore },
        });
        return booking;
    },
    async listBookings(params) {
        const { page, limit, skip } = (0, response_1.parsePagination)(params);
        const conds = [];
        const values = [];
        if (typeof params.farmerId === 'string') {
            values.push(params.farmerId);
            conds.push(`b.farmer_id = $${values.length}`);
        }
        if (typeof params.villageId === 'string') {
            values.push(params.villageId);
            conds.push(`b.village_id = $${values.length}`);
        }
        if (typeof params.status === 'string') {
            values.push(params.status);
            conds.push(`b.status = $${values.length}`);
        }
        if (typeof params.date === 'string') {
            values.push(params.date);
            conds.push(`b.required_date = $${values.length}::date`);
        }
        if (typeof params.equipmentId === 'string') {
            values.push(params.equipmentId);
            const idx = values.length;
            conds.push(`(b.requested_equipment_id = $${idx} OR EXISTS (SELECT 1 FROM booking_allocations ba WHERE ba.booking_id = b.id AND ba.equipment_id = $${idx} AND ba.status = 'ACTIVE'))`);
        }
        const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
        const countRes = await (0, db_1.query)(`SELECT COUNT(*)::text AS count FROM bookings b ${where}`, values);
        const total = Number(countRes.rows[0]?.count ?? 0);
        values.push(limit, skip);
        const res = await (0, db_1.query)(`SELECT b.id, b.booking_code AS "bookingCode", b.required_date AS "requiredDate",
              b.preferred_start_time AS "preferredStartTime", b.preferred_end_time AS "preferredEndTime",
              b.field_area_acres AS "fieldAreaAcres", b.crop_type AS "cropType", b.season,
              b.billing_unit AS "billingUnit", b.agreed_rate AS "agreedRate", b.rate_source AS "rateSource",
              b.status, b.priority_score AS "priorityScore", b.is_priority_overridden AS "isPriorityOverridden",
              json_build_object('id', f.id, 'farmerCode', f.farmer_code, 'fullName', f.full_name, 'mobileNumber', f.mobile_number) AS farmer,
              json_build_object('id', fld.id, 'name', fld.name, 'areaAcres', fld.area_acres) AS field,
              json_build_object('id', v.id, 'name', v.name) AS village,
              json_build_object('id', rs.id, 'code', rs.code, 'name', rs.name) AS "rentalService"
       FROM bookings b
       JOIN farmers f ON f.id = b.farmer_id
       JOIN fields fld ON fld.id = b.field_id
       JOIN villages v ON v.id = b.village_id
       JOIN rental_services rs ON rs.id = b.rental_service_id
       ${where}
       ORDER BY b.priority_score DESC, b.required_date ASC
       LIMIT $${values.length - 1} OFFSET $${values.length}`, values);
        return { items: res.rows, total, page, limit };
    },
    async getUpcomingBookings() {
        const res = await (0, db_1.query)(`SELECT b.*, f.farmer_code AS "farmerCode", f.full_name AS "farmerName", v.name AS "villageName", rs.name AS "serviceName"
       FROM bookings b
       JOIN farmers f ON f.id = b.farmer_id
       JOIN villages v ON v.id = b.village_id
       JOIN rental_services rs ON rs.id = b.rental_service_id
       WHERE b.required_date >= CURRENT_DATE AND b.status IN ('PENDING','CONFIRMED','SCHEDULED')
       ORDER BY b.required_date ASC, b.priority_score DESC`);
        return res.rows;
    },
    async getPendingBookings() {
        const res = await (0, db_1.query)(`SELECT b.*, f.farmer_code AS "farmerCode", f.full_name AS "farmerName", fld.name AS "fieldName",
              v.name AS "villageName", rs.name AS "serviceName"
       FROM bookings b
       JOIN farmers f ON f.id = b.farmer_id
       JOIN fields fld ON fld.id = b.field_id
       JOIN villages v ON v.id = b.village_id
       JOIN rental_services rs ON rs.id = b.rental_service_id
       WHERE b.status = 'PENDING'
       ORDER BY b.priority_score DESC, b.created_at ASC`);
        return res.rows;
    },
    async getBookingById(id) {
        const b = await (0, db_1.queryOne)(`SELECT b.*, f.full_name AS "farmerName", fld.name AS "fieldName", v.name AS "villageName", rs.name AS "serviceName"
       FROM bookings b
       JOIN farmers f ON f.id = b.farmer_id
       JOIN fields fld ON fld.id = b.field_id
       JOIN villages v ON v.id = b.village_id
       JOIN rental_services rs ON rs.id = b.rental_service_id
       WHERE b.id = $1`, [id]);
        if (!b)
            throw new errors_1.NotFoundError('Booking not found');
        const [allocs, jobs, invoices] = await Promise.all([
            (0, db_1.query)('SELECT * FROM booking_allocations WHERE booking_id = $1 ORDER BY created_at DESC', [id]),
            (0, db_1.query)('SELECT * FROM jobs WHERE booking_id = $1', [id]),
            (0, db_1.query)('SELECT * FROM invoices WHERE booking_id = $1', [id]),
        ]);
        return { ...b, allocations: allocs.rows, jobs: jobs.rows, invoices: invoices.rows };
    },
    async updateBooking(id, data, actorId) {
        const existing = await (0, db_1.queryOne)('SELECT * FROM bookings WHERE id = $1', [id]);
        if (!existing)
            throw new errors_1.NotFoundError('Booking not found');
        if (existing.status === enums_1.BookingStatus.CANCELLED || existing.status === enums_1.BookingStatus.COMPLETED) {
            throw new errors_1.BadRequestError(`Cannot modify a ${existing.status} booking`);
        }
        const dur = data.estimatedDurationMins ?? existing.estimated_duration_mins;
        const start = data.preferredStartTime ? new Date(data.preferredStartTime) : new Date(existing.preferred_start_time);
        const end = data.preferredStartTime || data.estimatedDurationMins
            ? new Date(start.getTime() + dur * 60000)
            : new Date(existing.preferred_end_time);
        const updated = await (0, db_1.queryOne)(`UPDATE bookings
       SET requested_equipment_id = COALESCE($1, requested_equipment_id),
           preferred_operator_id = COALESCE($2, preferred_operator_id),
           required_date = COALESCE($3, required_date),
           preferred_start_time = $4,
           estimated_duration_mins = $5,
           preferred_end_time = $6,
           special_instructions = COALESCE($7, special_instructions),
           status = COALESCE($8, status),
           updated_at = NOW()
       WHERE id = $9 RETURNING *`, [
            data.requestedEquipmentId ?? null, data.preferredOperatorId ?? null,
            data.requiredDate ? new Date(data.requiredDate) : null,
            start, dur, end, data.specialInstructions ?? null, data.status ?? null, id,
        ]);
        await audit_service_1.auditService.log({
            userId: actorId, action: 'UPDATE_BOOKING', entityType: 'BOOKING', entityId: id,
            oldValues: { status: existing.status }, newValues: { status: updated?.status },
        });
        return updated;
    },
    async overridePriority(id, priorityScore, reason, actorId) {
        const existing = await (0, db_1.queryOne)('SELECT * FROM bookings WHERE id = $1', [id]);
        if (!existing)
            throw new errors_1.NotFoundError('Booking not found');
        const updated = await (0, db_1.queryOne)(`UPDATE bookings
       SET priority_score = $1, is_priority_overridden = true, priority_override_reason = $2,
           priority_override_by_id = $3, updated_at = NOW()
       WHERE id = $4 RETURNING *`, [priorityScore, reason, actorId, id]);
        await audit_service_1.auditService.log({
            userId: actorId, action: 'OVERRIDE_BOOKING_PRIORITY', entityType: 'BOOKING', entityId: id,
            oldValues: { priorityScore: (0, response_1.toNum)(existing.priority_score) }, newValues: { priorityScore }, reason,
        });
        return updated;
    },
    async cancelBooking(id, reason, actorId) {
        const existing = await (0, db_1.queryOne)(`SELECT b.*, f.mobile_number, f.preferred_language
       FROM bookings b JOIN farmers f ON f.id = b.farmer_id WHERE b.id = $1`, [id]);
        if (!existing)
            throw new errors_1.NotFoundError('Booking not found');
        if (existing.status === enums_1.BookingStatus.COMPLETED)
            throw new errors_1.BadRequestError('Completed booking cannot be cancelled');
        const cancelled = await (0, db_1.withTransaction)(async (client) => {
            const allocs = await (0, db_1.query)(`UPDATE booking_allocations SET status = 'CANCELLED', override_reason = $1, updated_at = NOW()
         WHERE booking_id = $2 AND status = 'ACTIVE' RETURNING equipment_id`, [reason, id], client);
            await (0, db_1.query)(`UPDATE jobs SET status = 'CANCELLED', updated_at = NOW() WHERE booking_id = $1 AND status = 'ASSIGNED'`, [id], client);
            for (const a of allocs.rows) {
                await (0, db_1.query)(`UPDATE equipment SET status = 'AVAILABLE', updated_at = NOW() WHERE id = $1 AND status = 'RESERVED'`, [a.equipment_id], client);
            }
            return (0, db_1.queryOne)(`UPDATE bookings SET status = 'CANCELLED', cancellation_reason = $1, cancelled_at = NOW(), updated_at = NOW()
         WHERE id = $2 RETURNING *`, [reason, id], client);
        });
        await audit_service_1.auditService.log({ userId: actorId, action: 'CANCEL_BOOKING', entityType: 'BOOKING', entityId: id, reason });
        const tpl = notification_service_1.notificationTemplates.bookingRescheduled({
            bookingCode: existing.booking_code, newDate: 'CANCELLED', language: existing.preferred_language,
        });
        await notification_service_1.notificationService.send({
            type: enums_1.NotificationType.BOOKING_RESCHEDULED, recipientFarmerId: existing.farmer_id,
            recipientPhone: existing.mobile_number, title: `Booking Cancelled (${existing.booking_code})`,
            message: `${tpl.title}: ${reason}`, language: existing.preferred_language, entityType: 'BOOKING', entityId: id,
        });
        return cancelled;
    },
};
//# sourceMappingURL=booking.service.js.map