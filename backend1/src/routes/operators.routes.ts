import { Router } from 'express';
import { RoleName } from '../types/enums';
import { operatorService } from '../services/operator.service';
import { authenticate, authorize } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import {
  createOperatorPaymentSchema,
  createOperatorSchema,
  updateOperatorSchema,
} from '../validators/equipment.validator';
import { asyncHandler } from '../utils/date';
import { sendCreated, sendSuccess } from '../utils/response';

const router = Router();
router.use(authenticate);

router.get(
  '/payments/report',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.ACCOUNTANT),
  asyncHandler(async (req, res) => {
    return sendSuccess(
      res,
      await operatorService.getOperatorPaymentReport({
        startDate: req.query.startDate as string | undefined,
        endDate: req.query.endDate as string | undefined,
      }),
    );
  }),
);

router.post(
  '/payments',
  authorize(RoleName.ADMIN, RoleName.ACCOUNTANT),
  validate({ body: createOperatorPaymentSchema }),
  asyncHandler(async (req, res) => {
    return sendCreated(
      res,
      await operatorService.createOperatorPayment(req.body, req.user!.id),
      'Operator payment processed',
    );
  }),
);

router.get(
  '/',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.ACCOUNTANT),
  asyncHandler(async (req, res) => {
    return sendSuccess(res, await operatorService.listOperators(req.query as Record<string, unknown>));
  }),
);

router.get(
  '/:id',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.ACCOUNTANT, RoleName.OPERATOR),
  asyncHandler(async (req, res) => {
    return sendSuccess(res, await operatorService.getOperatorById(req.params.id));
  }),
);

router.post(
  '/',
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  validate({ body: createOperatorSchema }),
  asyncHandler(async (req, res) => {
    return sendCreated(res, await operatorService.createOperator(req.body, req.user!.id), 'Operator created');
  }),
);

router.patch(
  '/:id',
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  validate({ body: updateOperatorSchema }),
  asyncHandler(async (req, res) => {
    return sendSuccess(res, await operatorService.updateOperator(req.params.id, req.body, req.user!.id));
  }),
);

router.delete(
  '/:id',
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  asyncHandler(async (req, res) => {
    return sendSuccess(res, await operatorService.deleteOperator(req.params.id, req.user!.id), 'Operator deleted');
  }),
);

router.get(
  '/:id/jobs',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.OPERATOR),
  asyncHandler(async (req, res) => {
    return sendSuccess(res, await operatorService.getOperatorJobHistory(req.params.id));
  }),
);

export default router;
