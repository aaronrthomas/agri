import { Router } from 'express';
import { RoleName } from '../types/enums';
import { analyticsService } from '../services/analytics.service';
import { settingsService } from '../services/settings.service';
import { authenticate, authorize } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { updateSettingSchema } from '../validators/management.validator';
import { asyncHandler } from '../utils/date';
import { sendSuccess } from '../utils/response';

const router = Router();
router.use(authenticate);

router.get(
  '/stats',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.ACCOUNTANT),
  asyncHandler(async (req, res) => {
    const stats = await analyticsService.getDashboardStats({
      preset: req.query.preset as string | undefined,
      startDate: req.query.startDate as string | undefined,
      endDate: req.query.endDate as string | undefined,
    });
    return sendSuccess(res, stats);
  }),
);

router.get(
  '/settings',
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  asyncHandler(async (_req, res) => {
    return sendSuccess(res, await settingsService.listAll());
  }),
);

router.put(
  '/settings/:key',
  authorize(RoleName.ADMIN),
  validate({ body: updateSettingSchema }),
  asyncHandler(async (req, res) => {
    const updated = await settingsService.upsert(
      req.params.key,
      req.body.value,
      req.body.description,
      req.body.category,
    );
    return sendSuccess(res, updated, 'Configuration setting updated');
  }),
);

export default router;
