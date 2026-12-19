import { Router } from 'express';
import { RoleName } from '../types/enums';
import { toolRentalService } from '../services/billing.service';
import { authenticate, authorize } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { checkoutToolSchema, returnToolSchema } from '../validators/finance.validator';
import { asyncHandler } from '../utils/date';
import { sendCreated, sendSuccess } from '../utils/response';

const router = Router();
router.use(authenticate);

router.get(
  '/overdue',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.ACCOUNTANT),
  asyncHandler(async (_req, res) => {
    return sendSuccess(res, await toolRentalService.listOverdue());
  }),
);

router.get(
  '/',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.ACCOUNTANT),
  asyncHandler(async (req, res) => {
    return sendSuccess(res, await toolRentalService.listRentals(req.query as Record<string, unknown>));
  }),
);

router.post(
  '/checkout',
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  validate({ body: checkoutToolSchema }),
  asyncHandler(async (req, res) => {
    const rental = await toolRentalService.checkoutTool(req.body, req.user!.id);
    return sendCreated(res, rental, 'Tool checked out successfully');
  }),
);

router.post(
  '/:id/return',
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  validate({ body: returnToolSchema }),
  asyncHandler(async (req, res) => {
    const result = await toolRentalService.returnTool(req.params.id, req.body, req.user!.id);
    return sendSuccess(res, result, 'Tool returned and deposit reconciled');
  }),
);

export default router;
