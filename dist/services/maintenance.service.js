"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.inventoryService = exports.maintenanceService = void 0;
const db_1 = require("../config/db");
const enums_1 = require("../types/enums");
const codeGenerator_1 = require("../utils/codeGenerator");
const errors_1 = require("../utils/errors");
const response_1 = require("../utils/response");
const audit_service_1 = require("./audit.service");
const notification_service_1 = require("./notification.service");
const settings_service_1 = require("./settings.service");
exports.maintenanceService = {
    async listRecords(params) {
        const conds = [];
        const values = [];
        if (typeof params.equipmentId === 'string') {
            values.push(params.equipmentId);
            conds.push(`mr.equipment_id = $${values.length}`);
        }
        if (typeof params.status === 'string') {
            values.push(params.status);
            conds.push(`mr.status = $${values.length}`);
        }
        const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
        const res = await (0, db_1.query)(`SELECT mr.*,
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
       ORDER BY mr.reported_date DESC`, values);
        return res.rows;
    },
    async getServiceDueAlerts() {
        const warningHrs = await settings_service_1.settingsService.getNumber('maintenance.service_due_warning_hours', 25);
        const res = await (0, db_1.query)(`SELECT e.id, e.equipment_code, e.name, e.hour_meter_reading, e.next_service_due_hours,
              c.name AS category_name
       FROM equipment e
       JOIN equipment_categories c ON c.id = e.category_id
       WHERE e.is_active = true AND e.next_service_due_hours IS NOT NULL
         AND e.hour_meter_reading >= (e.next_service_due_hours - $1)
       ORDER BY (e.next_service_due_hours - e.hour_meter_reading) ASC`, [warningHrs]);
        return res.rows.map((eq) => {
            const currentHours = (0, response_1.toNum)(eq.hour_meter_reading);
            const nextServiceDueHours = (0, response_1.toNum)(eq.next_service_due_hours);
            return {
                id: eq.id,
                equipmentCode: eq.equipment_code,
                name: eq.name,
                category: eq.category_name,
                currentHours,
                nextServiceDueHours,
                remainingHours: (0, response_1.roundMoney)(nextServiceDueHours - currentHours),
                severity: currentHours >= nextServiceDueHours ? 'OVERDUE' : 'DUE_SOON',
            };
        });
    },
    async createRecord(data, actorId) {
        const eq = await (0, db_1.queryOne)('SELECT * FROM equipment WHERE id = $1', [data.equipmentId]);
        if (!eq)
            throw new errors_1.NotFoundError('Equipment not found');
        const record = await (0, db_1.withTransaction)(async (client) => {
            const code = await (0, codeGenerator_1.generateDocumentCode)(client, 'MNT');
            const status = data.assignedMechanic ? enums_1.MaintenanceStatus.ASSIGNED : enums_1.MaintenanceStatus.REPORTED;
            const created = await (0, db_1.queryOne)(`INSERT INTO maintenance_records (
           maintenance_code, equipment_id, maintenance_type, problem_description,
           reported_by_id, assigned_mechanic, mechanic_phone, meter_reading_at_report, status
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`, [
                code, data.equipmentId, data.maintenanceType, data.problemDescription,
                actorId, data.assignedMechanic ?? null, data.mechanicPhone ?? null,
                data.meterReadingAtReport ?? eq.hour_meter_reading, status,
            ], client);
            if (data.markOutOfService !== false) {
                await (0, db_1.query)(`UPDATE equipment SET status = 'UNDER_MAINTENANCE', updated_at = NOW() WHERE id = $1`, [data.equipmentId], client);
            }
            await audit_service_1.auditService.log({ userId: actorId, action: 'REPORT_MAINTENANCE', entityType: 'MAINTENANCE_RECORD', entityId: created.id, newValues: { code, equipmentId: data.equipmentId, type: data.maintenanceType } }, client);
            return created;
        });
        if (data.maintenanceType === 'BREAKDOWN') {
            await notification_service_1.notificationService.notifyRoles([enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER], {
                type: enums_1.NotificationType.MACHINE_BREAKDOWN,
                title: `Breakdown Reported: ${eq.equipment_code}`,
                message: `${eq.name} (${eq.equipment_code}): ${data.problemDescription}`,
                entityType: 'MAINTENANCE_RECORD',
                entityId: record.id,
            });
        }
        return record;
    },
    async recordSparePartUsage(maintenanceId, data, actorId) {
        const result = await (0, db_1.withTransaction)(async (client) => {
            const maint = await (0, db_1.queryOne)('SELECT * FROM maintenance_records WHERE id = $1', [maintenanceId], client);
            if (!maint)
                throw new errors_1.NotFoundError('Maintenance record not found');
            const part = await (0, db_1.queryOne)('SELECT id, part_code, name, current_stock, min_stock_level, unit_cost FROM spare_parts WHERE id = $1 FOR UPDATE', [data.sparePartId], client);
            if (!part)
                throw new errors_1.NotFoundError('Spare part not found');
            const currentStock = (0, response_1.toNum)(part.current_stock);
            if (data.quantityUsed > currentStock) {
                throw new errors_1.BadRequestError(`Insufficient stock for ${part.name}. Available: ${currentStock}, requested: ${data.quantityUsed}`);
            }
            const unitCost = (0, response_1.toNum)(part.unit_cost);
            const totalCost = (0, response_1.roundMoney)(unitCost * data.quantityUsed);
            const newStock = (0, response_1.roundMoney)(currentStock - data.quantityUsed);
            const usage = await (0, db_1.queryOne)(`INSERT INTO spare_part_usage (maintenance_record_id, spare_part_id, quantity_used, unit_cost, total_cost, remarks)
         VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`, [maintenanceId, data.sparePartId, data.quantityUsed, unitCost, totalCost, data.remarks ?? null], client);
            await (0, db_1.query)('UPDATE spare_parts SET current_stock = $1, updated_at = NOW() WHERE id = $2', [newStock, data.sparePartId], client);
            const newPartsCost = (0, response_1.roundMoney)((0, response_1.toNum)(maint.parts_cost) + totalCost);
            const newTotalCost = (0, response_1.roundMoney)((0, response_1.toNum)(maint.labor_cost) + newPartsCost);
            await (0, db_1.query)('UPDATE maintenance_records SET parts_cost = $1, total_repair_cost = $2, updated_at = NOW() WHERE id = $3', [newPartsCost, newTotalCost, maintenanceId], client);
            await audit_service_1.auditService.log({ userId: actorId, action: 'CONSUME_SPARE_PART', entityType: 'SPARE_PART', entityId: data.sparePartId, oldValues: { currentStock }, newValues: { currentStock: newStock, quantityUsed: data.quantityUsed, maintenanceId } }, client);
            return {
                usage,
                isLowStock: newStock <= (0, response_1.toNum)(part.min_stock_level),
                partMeta: { partCode: part.part_code, partName: part.name, currentStock: newStock, minStock: (0, response_1.toNum)(part.min_stock_level) },
            };
        });
        if (result.isLowStock) {
            const tpl = notification_service_1.notificationTemplates.lowStock(result.partMeta);
            await notification_service_1.notificationService.notifyRoles([enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER], {
                type: enums_1.NotificationType.SPARE_PART_LOW_STOCK, title: tpl.title, message: tpl.message,
                entityType: 'SPARE_PART', entityId: data.sparePartId,
            });
        }
        return result.usage;
    },
    async updateRecord(id, data, actorId) {
        const existing = await (0, db_1.queryOne)(`SELECT mr.*, e.hour_meter_reading, e.service_interval_hrs
       FROM maintenance_records mr JOIN equipment e ON e.id = mr.equipment_id WHERE mr.id = $1`, [id]);
        if (!existing)
            throw new errors_1.NotFoundError('Maintenance record not found');
        const defaultInterval = await settings_service_1.settingsService.getNumber('maintenance.default_service_interval_hours', 250);
        const laborCost = data.laborCost !== undefined ? data.laborCost : (0, response_1.toNum)(existing.labor_cost);
        const totalRepairCost = (0, response_1.roundMoney)(laborCost + (0, response_1.toNum)(existing.parts_cost));
        const isCompleting = data.status === enums_1.MaintenanceStatus.COMPLETED;
        const nextDue = data.nextServiceDueHours !== undefined
            ? data.nextServiceDueHours
            : isCompleting
                ? (0, response_1.roundMoney)((0, response_1.toNum)(existing.hour_meter_reading) + (existing.service_interval_hrs ? (0, response_1.toNum)(existing.service_interval_hrs) : defaultInterval))
                : existing.next_service_due_hours;
        return (0, db_1.withTransaction)(async (client) => {
            const updated = await (0, db_1.queryOne)(`UPDATE maintenance_records
         SET assigned_mechanic = COALESCE($1, assigned_mechanic),
             mechanic_phone = COALESCE($2, mechanic_phone),
             status = COALESCE($3, status),
             resolution_notes = COALESCE($4, resolution_notes),
             labor_cost = $5,
             total_repair_cost = $6,
             completion_date = CASE WHEN $7::boolean THEN NOW() ELSE completion_date END,
             next_service_due_hours = $8,
             updated_at = NOW()
         WHERE id = $9 RETURNING *`, [
                data.assignedMechanic ?? null, data.mechanicPhone ?? null, data.status ?? null,
                data.resolutionNotes ?? null, laborCost, totalRepairCost, isCompleting, nextDue, id,
            ], client);
            if (isCompleting) {
                await (0, db_1.query)(`UPDATE equipment
           SET status = 'AVAILABLE', last_service_date = NOW(), last_service_hours = hour_meter_reading,
               next_service_due_hours = $1, updated_at = NOW()
           WHERE id = $2`, [nextDue, existing.equipment_id], client);
            }
            await audit_service_1.auditService.log({ userId: actorId, action: 'UPDATE_MAINTENANCE', entityType: 'MAINTENANCE_RECORD', entityId: id, oldValues: { status: existing.status }, newValues: { status: updated.status, totalRepairCost } }, client);
            return updated;
        });
    },
};
exports.inventoryService = {
    async listSpareParts(lowStockOnly = false) {
        const res = await (0, db_1.query)('SELECT * FROM spare_parts WHERE is_active = true ORDER BY name ASC');
        const enriched = res.rows.map((p) => ({
            ...p,
            isLowStock: (0, response_1.toNum)(p.current_stock) <= (0, response_1.toNum)(p.min_stock_level),
        }));
        return lowStockOnly ? enriched.filter((p) => p.isLowStock) : enriched;
    },
    async createSparePart(data) {
        return (0, db_1.queryOne)(`INSERT INTO spare_parts (part_code, name, category, unit, current_stock, min_stock_level, unit_cost, supplier_name, storage_location)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`, [data.partCode, data.name, data.category ?? null, data.unit ?? 'PCS', data.currentStock ?? 0, data.minStockLevel ?? 2, data.unitCost ?? 0, data.supplierName ?? null, data.storageLocation ?? null]);
    },
    async adjustStock(id, delta, unitCost, reason, actorId) {
        return (0, db_1.withTransaction)(async (client) => {
            const part = await (0, db_1.queryOne)('SELECT * FROM spare_parts WHERE id = $1 FOR UPDATE', [id], client);
            if (!part)
                throw new errors_1.NotFoundError('Spare part not found');
            const nextStock = (0, response_1.roundMoney)((0, response_1.toNum)(part.current_stock) + delta);
            if (nextStock < 0) {
                throw new errors_1.BadRequestError(`Stock cannot go below zero (current: ${(0, response_1.toNum)(part.current_stock)}, delta: ${delta})`);
            }
            const updated = await (0, db_1.queryOne)(`UPDATE spare_parts SET current_stock = $1, unit_cost = COALESCE($2, unit_cost), updated_at = NOW()
         WHERE id = $3 RETURNING *`, [nextStock, unitCost ?? null, id], client);
            await audit_service_1.auditService.log({ userId: actorId, action: 'ADJUST_SPARE_PART_STOCK', entityType: 'SPARE_PART', entityId: id, oldValues: { currentStock: (0, response_1.toNum)(part.current_stock) }, newValues: { currentStock: nextStock, delta }, reason }, client);
            return { ...updated, isLowStock: nextStock <= (0, response_1.toNum)(updated.min_stock_level) };
        });
    },
};
//# sourceMappingURL=maintenance.service.js.map