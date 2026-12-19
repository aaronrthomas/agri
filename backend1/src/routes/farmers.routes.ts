import { Router } from 'express';
import { RoleName } from '../types/enums';
import { farmerService } from '../services/farmer.service';
import { authenticate, authorize } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import {
  createFarmerGroupSchema,
  createFarmerSchema,
  createVillageSchema,
  updateFarmerSchema,
  updateVillageSchema,
  upsertTravelTimeSchema,
} from '../validators/farmer.validator';
import { asyncHandler } from '../utils/date';
import { sendCreated, sendPaginated, sendSuccess } from '../utils/response';

const router = Router();
router.use(authenticate);

// Villages & Travel Times
router.get(
  '/villages',
  asyncHandler(async (_req, res) => {
    return sendSuccess(res, await farmerService.listVillages());
  }),
);

router.post(
  '/villages',
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  validate({ body: createVillageSchema }),
  asyncHandler(async (req, res) => {
    return sendCreated(res, await farmerService.createVillage(req.body, req.user!.id), 'Village created');
  }),
);

router.patch(
  '/villages/:id',
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  validate({ body: updateVillageSchema }),
  asyncHandler(async (req, res) => {
    return sendSuccess(res, await farmerService.updateVillage(req.params.id, req.body, req.user!.id));
  }),
);

router.get(
  '/travel-times',
  asyncHandler(async (_req, res) => {
    return sendSuccess(res, await farmerService.listTravelTimes());
  }),
);

router.post(
  '/travel-times',
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  validate({ body: upsertTravelTimeSchema }),
  asyncHandler(async (req, res) => {
    return sendSuccess(res, await farmerService.upsertTravelTime(req.body), 'Travel time saved');
  }),
);

// Farmer Groups
router.get(
  '/groups',
  asyncHandler(async (_req, res) => {
    return sendSuccess(res, await farmerService.listFarmerGroups());
  }),
);

router.post(
  '/groups',
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  validate({ body: createFarmerGroupSchema }),
  asyncHandler(async (req, res) => {
    return sendCreated(res, await farmerService.createFarmerGroup(req.body), 'Farmer group created');
  }),
);

// Farmers
router.get(
  '/',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.ACCOUNTANT, RoleName.OPERATOR),
  asyncHandler(async (req, res) => {
    const result = await farmerService.listFarmers(req.query as Record<string, unknown>);
    return sendPaginated(res, result.items, result.total, result.page, result.limit);
  }),
);

router.get(
  '/:id',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.ACCOUNTANT, RoleName.OPERATOR),
  asyncHandler(async (req, res) => {
    return sendSuccess(res, await farmerService.getFarmerById(req.params.id));
  }),
);

router.post(
  '/',
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  validate({ body: createFarmerSchema }),
  asyncHandler(async (req, res) => {
    return sendCreated(res, await farmerService.createFarmer(req.body, req.user!.id), 'Farmer registered');
  }),
);

router.patch(
  '/:id',
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  validate({ body: updateFarmerSchema }),
  asyncHandler(async (req, res) => {
    return sendSuccess(res, await farmerService.updateFarmer(req.params.id, req.body, req.user!.id));
  }),
);

router.delete(
  '/:id',
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  asyncHandler(async (req, res) => {
    return sendSuccess(res, await farmerService.deleteFarmer(req.params.id, req.user!.id), 'Farmer deleted');
  }),
);

router.get(
  '/:id/history',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.ACCOUNTANT),
  asyncHandler(async (req, res) => {
    return sendSuccess(res, await farmerService.getFarmerHistory(req.params.id));
  }),
);

router.get(
  '/:id/ledger',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.ACCOUNTANT),
  asyncHandler(async (req, res) => {
    return sendSuccess(res, await farmerService.getFarmerLedger(req.params.id));
  }),
);

export default router;
