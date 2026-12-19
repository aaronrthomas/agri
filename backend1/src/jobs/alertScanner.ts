import cron from 'node-cron';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { query } from '../config/db';
import { NotificationType, RoleName } from '../types/enums';
import { maintenanceService, inventoryService } from '../services/maintenance.service';
import { paymentService } from '../services/billing.service';
import { notificationService, notificationTemplates } from '../services/notification.service';

export async function runScheduledAlertScan() {
  let serviceDueCount = 0;
  let lowStockCount = 0;
  let overdueToolsCount = 0;
  let overdueInvoicesCount = 0;

  const serviceAlerts = await maintenanceService.getServiceDueAlerts();
  for (const eq of serviceAlerts) {
    const tpl = notificationTemplates.maintenanceDue({
      equipmentCode: eq.equipmentCode,
      equipmentName: eq.name,
      currentHours: eq.currentHours,
      dueHours: eq.nextServiceDueHours,
    });
    await notificationService.notifyRoles([RoleName.ADMIN, RoleName.MANAGER], {
      type: NotificationType.MAINTENANCE_DUE,
      title: tpl.title,
      message: tpl.message,
      entityType: 'EQUIPMENT',
      entityId: eq.id,
    });
    serviceDueCount += 1;
  }

  const lowParts = await inventoryService.listSpareParts(true);
  for (const part of lowParts) {
    const tpl = notificationTemplates.lowStock({
      partCode: part.part_code,
      partName: part.name,
      currentStock: Number(part.current_stock),
      minStock: Number(part.min_stock_level),
    });
    await notificationService.notifyRoles([RoleName.ADMIN, RoleName.MANAGER], {
      type: NotificationType.SPARE_PART_LOW_STOCK,
      title: tpl.title,
      message: tpl.message,
      entityType: 'SPARE_PART',
      entityId: part.id,
    });
    lowStockCount += 1;
  }

  const overdueTools = await query<any>(
    `SELECT tr.id, tr.rental_code, tr.expected_return_date, tr.farmer_id,
            e.name AS equipment_name, f.mobile_number, f.preferred_language
     FROM tool_rentals tr
     JOIN equipment e ON e.id = tr.equipment_id
     JOIN farmers f ON f.id = tr.farmer_id
     WHERE tr.status IN ('CHECKED_OUT', 'OVERDUE') AND tr.expected_return_date < NOW()`,
  );
  for (const rental of overdueTools.rows) {
    await query(`UPDATE tool_rentals SET status = 'OVERDUE', updated_at = NOW() WHERE id = $1`, [rental.id]);
    const tpl = notificationTemplates.toolReturnReminder({
      rentalCode: rental.rental_code,
      toolName: rental.equipment_name,
      dueDate: new Date(rental.expected_return_date).toISOString().split('T')[0],
      isOverdue: true,
    });
    await notificationService.send({
      type: NotificationType.TOOL_OVERDUE,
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

  const overdue = await paymentService.getOverdueReport();
  overdueInvoicesCount = overdue.count;

  await query('DELETE FROM revoked_tokens WHERE expires_at < NOW()');

  logger.info('Alert scan finished', {
    serviceDueCount, lowStockCount, overdueToolsCount, overdueInvoicesCount,
  });

  return { serviceDueCount, lowStockCount, overdueToolsCount, overdueInvoicesCount };
}

export function startCronJobs() {
  if (!env.ENABLE_CRON_JOBS) {
    logger.info('Cron jobs disabled via ENABLE_CRON_JOBS=false');
    return;
  }
  cron.schedule(env.ALERT_SCAN_CRON, () => {
    runScheduledAlertScan().catch((err) =>
      logger.error('Alert scan cron failed', { error: err instanceof Error ? err.message : String(err) }),
    );
  });
  logger.info('Scheduled alert scanner initialized', { cron: env.ALERT_SCAN_CRON });
}
