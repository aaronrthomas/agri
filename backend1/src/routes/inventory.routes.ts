import { Router } from 'express';
import { RoleName } from '../types/enums';
import { inventoryService } from '../services/maintenance.service';
import { authenticate, authorize } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import {
  adjustStockSchema,
  createSparePartSchema,
  updateSparePartSchema,
  usePartOnEquipmentSchema,
} from '../validators/management.validator';
import { asyncHandler } from '../utils/date';
import { sendCreated, sendSuccess } from '../utils/response';

const router = Router();
router.use(authenticate);

router.get(
  '/low-stock',
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  asyncHandler(async (_req, res) => {
    return sendSuccess(res, await inventoryService.listSpareParts(true));
  }),
);

router.get(
  '/',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.ACCOUNTANT),
  asyncHandler(async (req, res) => {
    const lowStockOnly = req.query.lowStockOnly === 'true';
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    return sendSuccess(res, await inventoryService.listSpareParts(lowStockOnly, search));
  }),
);

router.get(
  '/usage',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.ACCOUNTANT),
  asyncHandler(async (_req, res) => {
    return sendSuccess(res, await inventoryService.listUsage());
  }),
);

router.post(
  '/',
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  validate({ body: createSparePartSchema }),
  asyncHandler(async (req, res) => {
    return sendCreated(res, await inventoryService.createSparePart(req.body), 'Spare part added');
  }),
);

router.patch(
  '/:id',
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  validate({ body: updateSparePartSchema }),
  asyncHandler(async (req, res) => {
    return sendSuccess(res, await inventoryService.updateSparePart(req.params.id, req.body, req.user!.id), 'Spare part updated');
  }),
);

router.post(
  '/:id/usage',
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  validate({ body: usePartOnEquipmentSchema }),
  asyncHandler(async (req, res) => {
    const usage = await inventoryService.usePartOnEquipment(req.params.id, req.body, req.user!.id);
    return sendCreated(res, usage, 'Spare part usage recorded and stock deducted');
  }),
);

router.delete(
  '/:id',
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  asyncHandler(async (req, res) => {
    return sendSuccess(res, await inventoryService.deleteSparePart(req.params.id, req.user!.id), 'Spare part deleted');
  }),
);

router.post(
  '/:id/adjust',
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  validate({ body: adjustStockSchema }),
  asyncHandler(async (req, res) => {
    const result = await inventoryService.adjustStock(
      req.params.id,
      req.body.delta,
      req.body.unitCost,
      req.body.reason,
      req.user!.id,
    );
    return sendSuccess(res, result, 'Stock adjusted');
  }),
);

export default router;
