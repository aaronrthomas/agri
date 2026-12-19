import { Router } from 'express';
import { RoleName } from '../types/enums';
import { subsidyService } from '../services/analytics.service';
import { authenticate, authorize } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { createSubsidySchema, updateSubsidySchema } from '../validators/management.validator';
import { asyncHandler } from '../utils/date';
import { sendCreated, sendSuccess } from '../utils/response';

const router = Router();
router.use(authenticate);
router.use(authorize(RoleName.ADMIN, RoleName.ACCOUNTANT));

router.get(
  '/',
  asyncHandler(async (_req, res) => {
    return sendSuccess(res, await subsidyService.listClaims());
  }),
);

router.post(
  '/',
  validate({ body: createSubsidySchema }),
  asyncHandler(async (req, res) => {
    const claim = await subsidyService.createClaim(req.body, req.user!.id);
    return sendCreated(res, claim, 'Subsidy claim created');
  }),
);

router.patch(
  '/:id',
  validate({ body: updateSubsidySchema }),
  asyncHandler(async (req, res) => {
    return sendSuccess(res, await subsidyService.updateClaim(req.params.id, req.body), 'Subsidy claim updated');
  }),
);

export default router;
