"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.runScheduledAlertScan = runScheduledAlertScan;
exports.startCronJobs = startCronJobs;
const node_cron_1 = __importDefault(require("node-cron"));
const env_1 = require("../config/env");
const logger_1 = require("../config/logger");
const db_1 = require("../config/db");
const enums_1 = require("../types/enums");
const maintenance_service_1 = require("../services/maintenance.service");
const billing_service_1 = require("../services/billing.service");
const notification_service_1 = require("../services/notification.service");
async function runScheduledAlertScan() {
    let serviceDueCount = 0;
    let lowStockCount = 0;
    let overdueToolsCount = 0;
    let overdueInvoicesCount = 0;
    const serviceAlerts = await maintenance_service_1.maintenanceService.getServiceDueAlerts();
    for (const eq of serviceAlerts) {
        const tpl = notification_service_1.notificationTemplates.maintenanceDue({
            equipmentCode: eq.equipmentCode,
            equipmentName: eq.name,
            currentHours: eq.currentHours,
            dueHours: eq.nextServiceDueHours,
        });
        await notification_service_1.notificationService.notifyRoles([enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER], {
            type: enums_1.NotificationType.MAINTENANCE_DUE,
            title: tpl.title,
            message: tpl.message,
            entityType: 'EQUIPMENT',
            entityId: eq.id,
        });
        serviceDueCount += 1;
    }
    const lowParts = await maintenance_service_1.inventoryService.listSpareParts(true);
    for (const part of lowParts) {
        const tpl = notification_service_1.notificationTemplates.lowStock({
            partCode: part.part_code,
            partName: part.name,
            currentStock: Number(part.current_stock),
            minStock: Number(part.min_stock_level),
        });
        await notification_service_1.notificationService.notifyRoles([enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER], {
            type: enums_1.NotificationType.SPARE_PART_LOW_STOCK,
            title: tpl.title,
            message: tpl.message,
            entityType: 'SPARE_PART',
            entityId: part.id,
        });
        lowStockCount += 1;
    }
    const overdueTools = await (0, db_1.query)(`SELECT tr.id, tr.rental_code, tr.expected_return_date, tr.farmer_id,
            e.name AS equipment_name, f.mobile_number, f.preferred_language
     FROM tool_rentals tr
     JOIN equipment e ON e.id = tr.equipment_id
     JOIN farmers f ON f.id = tr.farmer_id
     WHERE tr.status IN ('CHECKED_OUT', 'OVERDUE') AND tr.expected_return_date < NOW()`);
    for (const rental of overdueTools.rows) {
        await (0, db_1.query)(`UPDATE tool_rentals SET status = 'OVERDUE', updated_at = NOW() WHERE id = $1`, [rental.id]);
        const tpl = notification_service_1.notificationTemplates.toolReturnReminder({
            rentalCode: rental.rental_code,
            toolName: rental.equipment_name,
            dueDate: new Date(rental.expected_return_date).toISOString().split('T')[0],
            isOverdue: true,
        });
        await notification_service_1.notificationService.send({
            type: enums_1.NotificationType.TOOL_OVERDUE,
            recipientFarmerId: rental.farmer_id,
            recipientPhone: rental.mobile_number,
            title: tpl.title,
            message: tpl.message,
            language: rental.preferred_language,
            entityType: 'TOOL_RENTAL',
            entityId: rental.id,
        });
        overdueToolsCount += 1;
    }
    const overdue = await billing_service_1.paymentService.getOverdueReport();
    overdueInvoicesCount = overdue.count;
    await (0, db_1.query)('DELETE FROM revoked_tokens WHERE expires_at < NOW()');
    logger_1.logger.info('Alert scan finished', {
        serviceDueCount, lowStockCount, overdueToolsCount, overdueInvoicesCount,
    });
    return { serviceDueCount, lowStockCount, overdueToolsCount, overdueInvoicesCount };
}
function startCronJobs() {
    if (!env_1.env.ENABLE_CRON_JOBS) {
        logger_1.logger.info('Cron jobs disabled via ENABLE_CRON_JOBS=false');
        return;
    }
    node_cron_1.default.schedule(env_1.env.ALERT_SCAN_CRON, () => {
        runScheduledAlertScan().catch((err) => logger_1.logger.error('Alert scan cron failed', { error: err instanceof Error ? err.message : String(err) }));
    });
    logger_1.logger.info('Scheduled alert scanner initialized', { cron: env_1.env.ALERT_SCAN_CRON });
}
//# sourceMappingURL=alertScanner.js.map