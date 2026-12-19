import { Router } from 'express';
import { query } from '../config/db';
import { notificationService } from '../services/notification.service';
import { authenticate, authorize } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { RoleName } from '../types/enums';
import { sendNotificationSchema } from '../validators/management.validator';
import { runScheduledAlertScan } from '../jobs/alertScanner';
import { asyncHandler } from '../utils/date';
import { sendCreated, sendSuccess } from '../utils/response';

const router = Router();
router.use(authenticate);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const isPrivileged = req.user!.role === RoleName.ADMIN || req.user!.role === RoleName.MANAGER;
    const notifications =
      isPrivileged && req.query.all === 'true'
        ? await query('SELECT * FROM notifications ORDER BY created_at DESC LIMIT 100')
        : await query('SELECT * FROM notifications WHERE recipient_user_id = $1 ORDER BY created_at DESC LIMIT 100', [req.user!.id]);
    return sendSuccess(res, notifications.rows);
  }),
);

router.post(
  '/',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.ACCOUNTANT),
  validate({ body: sendNotificationSchema }),
  asyncHandler(async (req, res) => {
    const n = await notificationService.send(req.body);
    return sendCreated(res, n, 'Notification queued/sent');
  }),
);

router.patch(
  '/:id/read',
  asyncHandler(async (req, res) => {
    const updated = await notificationService.markAsRead(req.params.id);
    return sendSuccess(res, updated, 'Notification marked as read');
  }),
);

router.post(
  '/scan-alerts',
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  asyncHandler(async (_req, res) => {
    const summary = await runScheduledAlertScan();
    return sendSuccess(res, summary, 'Alert scan completed');
  }),
);

export default router;
