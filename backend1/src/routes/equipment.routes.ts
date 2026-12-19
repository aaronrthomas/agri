import { Router } from 'express';
import { RoleName } from '../types/enums';
import { equipmentService } from '../services/equipment.service';
import { authenticate, authorize } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { createEquipmentSchema, updateEquipmentSchema } from '../validators/equipment.validator';
import { asyncHandler } from '../utils/date';
import { sendCreated, sendPaginated, sendSuccess } from '../utils/response';

const router = Router();
router.use(authenticate);

router.get(
  '/categories',
  asyncHandler(async (_req, res) => {
    return sendSuccess(res, await equipmentService.listCategories());
  }),
);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const result = await equipmentService.listEquipment(req.query as Record<string, unknown>);
    return sendPaginated(res, result.items, result.total, result.page, result.limit);
  }),
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    return sendSuccess(res, await equipmentService.getEquipmentById(req.params.id));
  }),
);

router.post(
  '/',
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  validate({ body: createEquipmentSchema }),
  asyncHandler(async (req, res) => {
    return sendCreated(res, await equipmentService.createEquipment(req.body, req.user!.id), 'Equipment registered');
  }),
);

router.patch(
  '/:id',
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  validate({ body: updateEquipmentSchema }),
  asyncHandler(async (req, res) => {
    return sendSuccess(res, await equipmentService.updateEquipment(req.params.id, req.body, req.user!.id));
  }),
);

router.delete(
  '/:id',
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  asyncHandler(async (req, res) => {
    return sendSuccess(res, await equipmentService.deleteEquipment(req.params.id, req.user!.id), 'Equipment deleted');
  }),
);

router.get(
  '/:id/history',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.ACCOUNTANT),
  asyncHandler(async (req, res) => {
    return sendSuccess(res, await equipmentService.getEquipmentHistory(req.params.id));
  }),
);

export default router;
