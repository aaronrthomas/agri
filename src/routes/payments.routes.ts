import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import { queryOne } from '../config/db';
import { paymentService } from '../services/billing.service';
import { authenticate, authorize } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { RoleName } from '../types/enums';
import { recordPaymentSchema, reversePaymentSchema } from '../validators/finance.validator';
import { asyncHandler } from '../utils/date';
import { NotFoundError } from '../utils/errors';
import { sendCreated, sendSuccess } from '../utils/response';

const router = Router();
router.use(authenticate);

router.get(
  '/overdue',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.ACCOUNTANT),
  asyncHandler(async (_req, res) => {
    return sendSuccess(res, await paymentService.getOverdueReport());
  }),
);

router.post(
  '/reminders/send',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.ACCOUNTANT),
  asyncHandler(async (_req, res) => {
    return sendSuccess(res, await paymentService.sendPaymentReminders(), 'Payment reminders processed');
  }),
);

router.get(
  '/',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.ACCOUNTANT),
  asyncHandler(async (req, res) => {
    return sendSuccess(res, await paymentService.listPayments(req.query as Record<string, unknown>));
  }),
);

router.post(
  '/',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.ACCOUNTANT),
  validate({ body: recordPaymentSchema }),
  asyncHandler(async (req, res) => {
    const payment = await paymentService.recordPayment(req.body, req.user!.id);
    return sendCreated(res, payment, 'Payment recorded successfully');
  }),
);

router.post(
  '/:id/reverse',
  authorize(RoleName.ADMIN, RoleName.ACCOUNTANT),
  validate({ body: reversePaymentSchema }),
  asyncHandler(async (req, res) => {
    const result = await paymentService.reversePayment(req.params.id, req.body.reason, req.user!.id);
    return sendSuccess(res, result, 'Payment reversed with immutable audit trail');
  }),
);

router.get(
  '/:id/receipt',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.ACCOUNTANT),
  asyncHandler(async (req, res) => {
    const payment = await queryOne<{ receipt_pdf_path: string | null }>(
      'SELECT receipt_pdf_path FROM payments WHERE id = $1',
      [req.params.id],
    );
    if (!payment || !payment.receipt_pdf_path) {
      throw new NotFoundError('Payment receipt PDF not found');
    }
    const absPath = path.resolve(process.cwd(), payment.receipt_pdf_path);
    if (!fs.existsSync(absPath)) throw new NotFoundError('Receipt file missing on local disk');
    return res.download(absPath, path.basename(absPath));
  }),
);

export default router;
