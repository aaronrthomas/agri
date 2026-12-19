import { Router } from 'express';
import { RoleName } from '../types/enums';
import { maintenanceService } from '../services/maintenance.service';
import { authenticate, authorize } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import {
  createMaintenanceSchema,
  updateMaintenanceSchema,
  useSparePartSchema,
} from '../validators/management.validator';
import { asyncHandler } from '../utils/date';
import { sendCreated, sendSuccess } from '../utils/response';

const router = Router();
router.use(authenticate);

router.get(
  '/service-due',
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  asyncHandler(async (_req, res) => {
    return sendSuccess(res, await maintenanceService.getServiceDueAlerts());
  }),
);

router.get(
  '/',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.ACCOUNTANT),
  asyncHandler(async (req, res) => {
    return sendSuccess(res, await maintenanceService.listRecords(req.query as Record<string, unknown>));
  }),
);

router.post(
  '/',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.OPERATOR),
  validate({ body: createMaintenanceSchema }),
  asyncHandler(async (req, res) => {
    const record = await maintenanceService.createRecord(req.body, req.user!.id);
    return sendCreated(res, record, 'Maintenance record created');
  }),
);

router.patch(
  '/:id',
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  validate({ body: updateMaintenanceSchema }),
  asyncHandler(async (req, res) => {
    return sendSuccess(res, await maintenanceService.updateRecord(req.params.id, req.body, req.user!.id));
  }),
);

router.post(
  '/:id/parts',
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  validate({ body: useSparePartSchema }),
  asyncHandler(async (req, res) => {
    const usage = await maintenanceService.recordSparePartUsage(req.params.id, req.body, req.user!.id);
    return sendCreated(res, usage, 'Spare part usage recorded and stock deducted');
  }),
);

export default router;
