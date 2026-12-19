import { Router } from 'express';
import { RoleName } from '../types/enums';
import { analyticsService } from '../services/analytics.service';
import { authenticate, authorize } from '../middleware/auth.middleware';
import { asyncHandler } from '../utils/date';
import { sendSuccess } from '../utils/response';

const router = Router();
router.use(authenticate);
router.use(authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.ACCOUNTANT));

router.get(
  '/machines',
  asyncHandler(async (req, res) => {
    return sendSuccess(
      res,
      await analyticsService.getMachineAnalytics({
        preset: req.query.preset as string | undefined,
        startDate: req.query.startDate as string | undefined,
        endDate: req.query.endDate as string | undefined,
      }),
    );
  }),
);

router.get(
  '/villages',
  asyncHandler(async (req, res) => {
    return sendSuccess(
      res,
      await analyticsService.getVillageAnalytics({
        preset: req.query.preset as string | undefined,
        startDate: req.query.startDate as string | undefined,
        endDate: req.query.endDate as string | undefined,
      }),
    );
  }),
);

router.get(
  '/farmer-balances',
  asyncHandler(async (_req, res) => {
    return sendSuccess(res, await analyticsService.getFarmerBalancesReport());
  }),
);

router.get(
  '/operators',
  asyncHandler(async (req, res) => {
    return sendSuccess(
      res,
      await analyticsService.getOperatorHoursReport({
        preset: req.query.preset as string | undefined,
        startDate: req.query.startDate as string | undefined,
        endDate: req.query.endDate as string | undefined,
      }),
    );
  }),
);

router.get(
  '/revenue/monthly',
  asyncHandler(async (req, res) => {
    const year = req.query.year ? Number(req.query.year) : undefined;
    return sendSuccess(res, await analyticsService.getMonthlyRevenueReport(year));
  }),
);

router.get(
  '/revenue/seasonal',
  asyncHandler(async (_req, res) => {
    return sendSuccess(res, await analyticsService.getSeasonalRevenueReport());
  }),
);

export default router;
