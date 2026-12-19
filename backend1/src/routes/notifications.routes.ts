import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne } from '../config/db';
import { notificationService } from '../services/notification.service';
import { authenticate, authorize } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { RoleName } from '../types/enums';
import { sendNotificationSchema } from '../validators/management.validator';
import { runScheduledAlertScan } from '../jobs/alertScanner';
import { asyncHandler } from '../utils/date';
import { NotFoundError } from '../utils/errors';
import { sendCreated, sendSuccess } from '../utils/response';

const logMissedCallSchema = z.object({
  phone: z.string().trim().min(7, 'Enter a valid phone number').max(20),
  callerName: z.string().trim().max(150).optional().nullable(),
  farmerId: z.string().uuid().optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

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

// Missed-call log (stored in notifications with entity_type = 'MISSED_CALL')
router.get(
  '/missed-calls',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.ACCOUNTANT),
  asyncHandler(async (_req, res) => {
    const rows = await query(
      `SELECT n.id, n.recipient_phone AS phone, n.title AS "callerName",
              n.message AS notes, n.status, n.recipient_farmer_id AS "farmerId",
              f.full_name AS "farmerName", f.farmer_code AS "farmerCode",
              v.name AS "villageName",
              n.created_at AS "createdAt", n.read_at AS "resolvedAt"
       FROM notifications n
       LEFT JOIN farmers f ON f.id = n.recipient_farmer_id
       LEFT JOIN villages v ON v.id = f.village_id
       WHERE n.entity_type = 'MISSED_CALL'
       ORDER BY (CASE WHEN n.status = 'READ' THEN 1 ELSE 0 END) ASC, n.created_at DESC
       LIMIT 100`,
    );
    return sendSuccess(res, rows.rows);
  }),
);

router.post(
  '/missed-calls',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.ACCOUNTANT),
  validate({ body: logMissedCallSchema }),
  asyncHandler(async (req, res) => {
    const { phone, callerName, notes } = req.body;
    let farmerId: string | null = req.body.farmerId ?? null;
    let matchedName: string | null = null;

    if (!farmerId) {
      const matched = await queryOne<{ id: string; full_name: string }>(
        `SELECT id, full_name FROM farmers
         WHERE RIGHT(REGEXP_REPLACE(mobile_number, '\\D', '', 'g'), 10) = RIGHT(REGEXP_REPLACE($1, '\\D', '', 'g'), 10)
         LIMIT 1`,
        [phone],
      );
      if (matched) {
        farmerId = matched.id;
        matchedName = matched.full_name;
      }
    }

    const title = callerName || matchedName || 'Missed Call';
    const message = notes || 'Missed call logged — pending callback';

    const inserted = await queryOne(
      `INSERT INTO notifications (
         type, channel, status, recipient_user_id, recipient_farmer_id,
         recipient_phone, title, message, entity_type
       )
       VALUES ('GENERAL', 'IN_APP', 'PENDING', $1, $2, $3, $4, $5, 'MISSED_CALL')
       RETURNING id, recipient_phone AS phone, title AS "callerName",
                 message AS notes, status, recipient_farmer_id AS "farmerId",
                 created_at AS "createdAt", read_at AS "resolvedAt"`,
      [req.user!.id, farmerId, phone, title, message],
    );
    return sendCreated(res, { ...inserted, farmerName: matchedName }, 'Missed call logged');
  }),
);

router.patch(
  '/missed-calls/:id/resolve',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.ACCOUNTANT),
  asyncHandler(async (req, res) => {
    const updated = await queryOne(
      `UPDATE notifications
       SET status = 'READ', read_at = NOW()
       WHERE id = $1 AND entity_type = 'MISSED_CALL'
       RETURNING id, recipient_phone AS phone, title AS "callerName",
                 message AS notes, status, recipient_farmer_id AS "farmerId",
                 created_at AS "createdAt", read_at AS "resolvedAt"`,
      [req.params.id],
    );
    if (!updated) throw new NotFoundError('Missed call record not found');
    return sendSuccess(res, updated, 'Marked as called back');
  }),
);

export default router;
