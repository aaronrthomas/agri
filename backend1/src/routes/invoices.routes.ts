import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import { RoleName } from '../types/enums';
import { billingService } from '../services/billing.service';
import { authenticate, authorize } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { generateJobInvoiceSchema } from '../validators/finance.validator';
import { asyncHandler } from '../utils/date';
import { NotFoundError } from '../utils/errors';
import { sendCreated, sendSuccess } from '../utils/response';

const router = Router();
router.use(authenticate);

router.get(
  '/',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.ACCOUNTANT),
  asyncHandler(async (req, res) => {
    return sendSuccess(res, await billingService.listInvoices(req.query as Record<string, unknown>));
  }),
);

router.get(
  '/:id',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.ACCOUNTANT),
  asyncHandler(async (req, res) => {
    return sendSuccess(res, await billingService.getInvoiceById(req.params.id));
  }),
);

router.post(
  '/from-job',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.ACCOUNTANT),
  validate({ body: generateJobInvoiceSchema }),
  asyncHandler(async (req, res) => {
    const invoice = await billingService.generateInvoiceFromJob(req.body, req.user!.id);
    return sendCreated(res, invoice, 'Invoice generated from job measurements');
  }),
);

router.get(
  '/:id/pdf',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.ACCOUNTANT),
  asyncHandler(async (req, res) => {
    const relPath = await billingService.generateInvoicePdfFile(req.params.id);
    const absPath = path.resolve(process.cwd(), relPath);
    if (!fs.existsSync(absPath)) throw new NotFoundError('Generated PDF not found');
    return res.download(absPath, path.basename(absPath));
  }),
);

export default router;
