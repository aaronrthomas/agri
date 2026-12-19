import { Router } from 'express';
import { RoleName } from '../types/enums';
import { farmerService } from '../services/farmer.service';
import { authenticate, authorize } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { createFieldSchema, updateFieldSchema } from '../validators/farmer.validator';
import { asyncHandler } from '../utils/date';
import { sendCreated, sendSuccess } from '../utils/response';

const router = Router();
router.use(authenticate);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    return sendSuccess(res, await farmerService.listFields(req.query as Record<string, unknown>));
  }),
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    return sendSuccess(res, await farmerService.getFieldById(req.params.id));
  }),
);

router.post(
  '/',
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  validate({ body: createFieldSchema }),
  asyncHandler(async (req, res) => {
    return sendCreated(res, await farmerService.createField(req.body), 'Field added and stored in acres');
  }),
);

router.patch(
  '/:id',
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  validate({ body: updateFieldSchema }),
  asyncHandler(async (req, res) => {
    return sendSuccess(res, await farmerService.updateField(req.params.id, req.body));
  }),
);

router.delete(
  '/:id',
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  asyncHandler(async (req, res) => {
    await farmerService.deleteField(req.params.id);
    return sendSuccess(res, null, 'Field deleted');
  }),
);

export default router;
