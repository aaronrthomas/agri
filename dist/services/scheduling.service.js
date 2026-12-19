"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.schedulingService = void 0;
const db_1 = require("../config/db");
const enums_1 = require("../types/enums");
const codeGenerator_1 = require("../utils/codeGenerator");
const errors_1 = require("../utils/errors");
const audit_service_1 = require("./audit.service");
const notification_service_1 = require("./notification.service");
const settings_service_1 = require("./settings.service");
const UNALLOCATABLE_STATUSES = [
    enums_1.EquipmentStatus.UNDER_MAINTENANCE,
    enums_1.EquipmentStatus.OUT_OF_SERVICE,
];
exports.schedulingService = {
    async getTravelMinutes(fromVillageId, toVillageId) {
        if (!fromVillageId || fromVillageId === toVillageId)
            return 0;
        const pair = await (0, db_1.queryOne)('SELECT estimated_minutes FROM village_travel_times WHERE from_village_id = $1 AND to_village_id = $2', [fromVillageId, toVillageId]);
        if (pair)
            return pair.estimated_minutes;
        const dest = await (0, db_1.queryOne)('SELECT default_travel_mins FROM villages WHERE id = $1', [toVillageId]);
        if (dest)
            return dest.default_travel_mins;
        return settings_service_1.settingsService.getNumber('scheduling.default_travel_buffer_mins', 20);
    },
    async checkAvailability(params) {
        if (params.endTime <= params.startTime) {
            throw new errors_1.BadRequestError('End time must be after start time');
        }
        let equipmentAvailable = true;
        let equipmentConflicts = [];
        let equipmentIssue = null;
        if (params.equipmentId) {
            const eq = await (0, db_1.queryOne)('SELECT * FROM equipment WHERE id = $1', [params.equipmentId]);
            if (!eq || !eq.is_active) {
                equipmentAvailable = false;
                equipmentIssue = 'Equipment not found or inactive';
            }
            else if (UNALLOCATABLE_STATUSES.includes(eq.status)) {
                equipmentAvailable = false;
                equipmentIssue = `Equipment is currently ${eq.status} and cannot be allocated`;
            }
            else {
                const res = await (0, db_1.query)(`SELECT ba.*, b.booking_code AS "bookingCode", v.name AS "villageName"
           FROM booking_allocations ba
           JOIN bookings b ON b.id = ba.booking_id
           JOIN villages v ON v.id = b.village_id
           WHERE ba.equipment_id = $1 AND ba.status = 'ACTIVE'
             AND ($4::uuid IS NULL OR ba.id <> $4)
             AND ba.blocked_start < $3 AND ba.blocked_end > $2`, [params.equipmentId, params.startTime, params.endTime, params.excludeAllocationId ?? null]);
                equipmentConflicts = res.rows;
                if (equipmentConflicts.length > 0)
                    equipmentAvailable = false;
            }
        }
        let operatorAvailable = true;
        let operatorConflicts = [];
        let operatorIssue = null;
        if (params.operatorId) {
            const op = await (0, db_1.queryOne)('SELECT * FROM operators WHERE id = $1', [params.operatorId]);
            if (!op || op.employment_status !== 'ACTIVE' || !op.is_available) {
                operatorAvailable = false;
                operatorIssue = 'Operator is not active or marked unavailable';
            }
            else {
                const res = await (0, db_1.query)(`SELECT ba.*, b.booking_code AS "bookingCode", v.name AS "villageName"
           FROM booking_allocations ba
           JOIN bookings b ON b.id = ba.booking_id
           JOIN villages v ON v.id = b.village_id
           WHERE ba.operator_id = $1 AND ba.status = 'ACTIVE'
             AND ($4::uuid IS NULL OR ba.id <> $4)
             AND ba.blocked_start < $3 AND ba.blocked_end > $2`, [params.operatorId, params.startTime, params.endTime, params.excludeAllocationId ?? null]);
                operatorConflicts = res.rows;
                if (operatorConflicts.length > 0)
                    operatorAvailable = false;
            }
        }
        return {
            available: equipmentAvailable && operatorAvailable,
            equipment: { available: equipmentAvailable, issue: equipmentIssue, conflicts: equipmentConflicts },
            operator: { available: operatorAvailable, issue: operatorIssue, conflicts: operatorConflicts },
        };
    },
    /**
     * Race-condition-safe transactional booking allocation using PostgreSQL:
     * - SELECT ... FOR UPDATE row locks on equipment & operators
     * - Inter-village travel buffers applied around scheduled window
     * - Database-level btree_gist EXCLUDE constraint guarantees zero overlaps even under high concurrency
     */
    async allocateBooking(data, actorId) {
        const start = new Date(data.scheduledStart);
        const end = new Date(data.scheduledEnd);
        if (end <= start)
            throw new errors_1.BadRequestError('scheduledEnd must be after scheduledStart');
        const booking = await (0, db_1.queryOne)(`SELECT b.*, f.mobile_number, f.preferred_language, rs.name AS service_name
       FROM bookings b
       JOIN farmers f ON f.id = b.farmer_id
       JOIN rental_services rs ON rs.id = b.rental_service_id
       WHERE b.id = $1`, [data.bookingId]);
        if (!booking)
            throw new errors_1.NotFoundError('Booking not found');
        if (booking.status === 'CANCELLED' || booking.status === 'COMPLETED') {
            throw new errors_1.BadRequestError(`Cannot allocate a ${booking.status} booking`);
        }
        const result = await (0, db_1.withTransaction)(async (client) => {
            const eqRow = await (0, db_1.queryOne)('SELECT id, status, current_village_id FROM equipment WHERE id = $1 FOR UPDATE', [data.equipmentId], client);
            if (!eqRow)
                throw new errors_1.NotFoundError('Equipment not found');
            if (UNALLOCATABLE_STATUSES.includes(eqRow.status)) {
                throw new errors_1.ConflictError(`Equipment cannot be allocated while ${eqRow.status}`);
            }
            const opRow = await (0, db_1.queryOne)('SELECT id, employment_status, is_available FROM operators WHERE id = $1 FOR UPDATE', [data.operatorId], client);
            if (!opRow)
                throw new errors_1.NotFoundError('Operator not found');
            if (opRow.employment_status !== 'ACTIVE' || !opRow.is_available) {
                throw new errors_1.ConflictError('Operator is unavailable or not active');
            }
            // Inter-village travel time buffer calculation
            const prevAlloc = await (0, db_1.queryOne)(`SELECT b.village_id FROM booking_allocations ba
         JOIN bookings b ON b.id = ba.booking_id
         WHERE ba.equipment_id = $1 AND ba.status = 'ACTIVE' AND ba.scheduled_end <= $2
         ORDER BY ba.scheduled_end DESC LIMIT 1`, [data.equipmentId, start], client);
            const originVillageId = prevAlloc?.village_id ?? eqRow.current_village_id;
            const travelBefore = await this.getTravelMinutes(originVillageId, booking.village_id);
            const nextAlloc = await (0, db_1.queryOne)(`SELECT b.village_id FROM booking_allocations ba
         JOIN bookings b ON b.id = ba.booking_id
         WHERE ba.equipment_id = $1 AND ba.status = 'ACTIVE' AND ba.scheduled_start >= $2
         ORDER BY ba.scheduled_start ASC LIMIT 1`, [data.equipmentId, end], client);
            const travelAfter = nextAlloc ? await this.getTravelMinutes(booking.village_id, nextAlloc.village_id) : 0;
            const blockedStart = new Date(start.getTime() - travelBefore * 60000);
            const blockedEnd = new Date(end.getTime() + travelAfter * 60000);
            // Explicit check inside lock (PG EXCLUDE constraint also enforces at storage engine level)
            const conflict = await (0, db_1.queryOne)(`SELECT b.booking_code FROM booking_allocations ba
         JOIN bookings b ON b.id = ba.booking_id
         WHERE ba.status = 'ACTIVE' AND ba.blocked_start < $4 AND ba.blocked_end > $3
           AND (ba.equipment_id = $1 OR ba.operator_id = $2)
         LIMIT 1`, [data.equipmentId, data.operatorId, blockedStart, blockedEnd], client);
            if (conflict) {
                throw new errors_1.ConflictError(`Double-booking conflict with booking ${conflict.booking_code} (including ${travelBefore}m before / ${travelAfter}m after travel buffer)`);
            }
            const allocation = await (0, db_1.queryOne)(`INSERT INTO booking_allocations (
           booking_id, equipment_id, operator_id, scheduled_start, scheduled_end,
           travel_buffer_before_mins, travel_buffer_after_mins, blocked_start, blocked_end,
           status, override_reason, created_by_id
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'ACTIVE',$10,$11)
         RETURNING *`, [
                booking.id, data.equipmentId, data.operatorId, start, end,
                travelBefore, travelAfter, blockedStart, blockedEnd, data.overrideReason ?? null, actorId,
            ], client);
            const jobCode = await (0, codeGenerator_1.generateDocumentCode)(client, 'JOB');
            const job = await (0, db_1.queryOne)(`INSERT INTO jobs (job_code, booking_id, allocation_id, equipment_id, operator_id, status)
         VALUES ($1,$2,$3,$4,$5,'ASSIGNED') RETURNING *`, [jobCode, booking.id, allocation.id, data.equipmentId, data.operatorId], client);
            await (0, db_1.query)(`UPDATE bookings SET status = 'SCHEDULED', updated_at = NOW() WHERE id = $1`, [booking.id], client);
            if (eqRow.status === enums_1.EquipmentStatus.AVAILABLE) {
                await (0, db_1.query)(`UPDATE equipment SET status = 'RESERVED', updated_at = NOW() WHERE id = $1`, [data.equipmentId], client);
            }
            await audit_service_1.auditService.log({
                userId: actorId, action: 'ALLOCATE_BOOKING', entityType: 'BOOKING_ALLOCATION', entityId: allocation.id,
                newValues: { bookingId: booking.id, equipmentId: data.equipmentId, operatorId: data.operatorId, blockedStart, blockedEnd, travelBefore, travelAfter },
                reason: data.overrideReason ?? null,
            }, client);
            return { allocation, job };
        });
        const tpl = notification_service_1.notificationTemplates.bookingConfirmed({
            bookingCode: booking.booking_code, date: start.toISOString().split('T')[0],
            service: booking.service_name, language: booking.preferred_language,
        });
        await notification_service_1.notificationService.send({
            type: enums_1.NotificationType.BOOKING_CONFIRMED, recipientFarmerId: booking.farmer_id,
            recipientPhone: booking.mobile_number, title: tpl.title, message: tpl.message,
            language: booking.preferred_language, entityType: 'BOOKING', entityId: booking.id,
        });
        return result;
    },
    async rescheduleAllocation(allocationId, data, actorId) {
        const existing = await (0, db_1.queryOne)('SELECT * FROM booking_allocations WHERE id = $1', [allocationId]);
        if (!existing)
            throw new errors_1.NotFoundError('Allocation not found');
        if (existing.status !== enums_1.AllocationStatus.ACTIVE) {
            throw new errors_1.BadRequestError('Only active allocations can be rescheduled');
        }
        const equipmentId = data.equipmentId ?? existing.equipment_id;
        const operatorId = data.operatorId ?? existing.operator_id;
        const start = new Date(data.scheduledStart);
        const end = new Date(data.scheduledEnd);
        return (0, db_1.withTransaction)(async (client) => {
            await (0, db_1.query)(`UPDATE booking_allocations SET status = 'CANCELLED', override_reason = $1, updated_at = NOW() WHERE id = $2`, [data.reason, allocationId], client);
            const eq = await (0, db_1.queryOne)('SELECT status FROM equipment WHERE id = $1 FOR UPDATE', [equipmentId], client);
            if (!eq || UNALLOCATABLE_STATUSES.includes(eq.status)) {
                throw new errors_1.ConflictError('Selected equipment is out of service or under maintenance');
            }
            const updated = await (0, db_1.queryOne)(`INSERT INTO booking_allocations (
           booking_id, equipment_id, operator_id, scheduled_start, scheduled_end,
           blocked_start, blocked_end, status, override_reason, created_by_id
         ) VALUES ($1,$2,$3,$4,$5,$4,$5,'ACTIVE',$6,$7) RETURNING *`, [existing.booking_id, equipmentId, operatorId, start, end, data.reason, actorId], client);
            await (0, db_1.query)(`UPDATE jobs SET allocation_id = $1, equipment_id = $2, operator_id = $3, updated_at = NOW() WHERE allocation_id = $4`, [updated.id, equipmentId, operatorId, allocationId], client);
            await audit_service_1.auditService.log({
                userId: actorId, action: 'RESCHEDULE_ALLOCATION', entityType: 'BOOKING_ALLOCATION', entityId: updated.id,
                oldValues: { equipmentId: existing.equipment_id, operatorId: existing.operator_id, scheduledStart: existing.scheduled_start },
                newValues: { equipmentId, operatorId, scheduledStart: start }, reason: data.reason,
            }, client);
            return updated;
        });
    },
    async getSchedule(params) {
        const view = (params.view || 'daily').toLowerCase();
        const start = params.startDate ? new Date(params.startDate) : new Date();
        start.setHours(0, 0, 0, 0);
        let end;
        if (params.endDate) {
            end = new Date(params.endDate);
            end.setHours(23, 59, 59, 999);
        }
        else if (view === 'weekly') {
            end = new Date(start);
            end.setDate(start.getDate() + 6);
            end.setHours(23, 59, 59, 999);
        }
        else if (view === 'seasonal') {
            end = new Date(start);
            end.setMonth(start.getMonth() + 4);
            end.setHours(23, 59, 59, 999);
        }
        else {
            end = new Date(start);
            end.setHours(23, 59, 59, 999);
        }
        const res = await (0, db_1.query)(`SELECT ba.*, b.booking_code AS "bookingCode", f.full_name AS "farmerName", f.mobile_number AS "farmerMobile",
              v.name AS "villageName", rs.name AS "serviceName",
              e.equipment_code AS "equipmentCode", e.name AS "equipmentName",
              o.operator_code AS "operatorCode", o.full_name AS "operatorName"
       FROM booking_allocations ba
       JOIN bookings b ON b.id = ba.booking_id
       JOIN farmers f ON f.id = b.farmer_id
       JOIN villages v ON v.id = b.village_id
       JOIN rental_services rs ON rs.id = b.rental_service_id
       JOIN equipment e ON e.id = ba.equipment_id
       JOIN operators o ON o.id = ba.operator_id
       WHERE ba.status = 'ACTIVE' AND ba.scheduled_start <= $2 AND ba.scheduled_end >= $1
       ORDER BY ba.scheduled_start ASC`, [start, end]);
        return { view, startDate: start, endDate: end, totalAllocations: res.rows.length, allocations: res.rows };
    },
};
//# sourceMappingURL=scheduling.service.js.map