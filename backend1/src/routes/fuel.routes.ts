import { Router } from 'express';
import { RoleName } from '../types/enums';
import { fuelService } from '../services/fuel.service';
import { authenticate, authorize } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { toRelativeUploadPath, uploadFuelReceipt } from '../middleware/upload.middleware';
import { createFuelRecordSchema } from '../validators/operations.validator';
import { asyncHandler } from '../utils/date';
import { sendCreated, sendSuccess } from '../utils/response';

const router = Router();
router.use(authenticate);

router.get(
  '/report',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.ACCOUNTANT),
  asyncHandler(async (req, res) => {
    return sendSuccess(
      res,
      await fuelService.getEquipmentFuelReport({
        startDate: req.query.startDate as string | undefined,
        endDate: req.query.endDate as string | undefined,
      }),
    );
  }),
);

router.get(
  '/job/:jobId',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.ACCOUNTANT, RoleName.OPERATOR),
  asyncHandler(async (req, res) => {
    return sendSuccess(res, await fuelService.getFuelCostByJob(req.params.jobId));
  }),
);

router.get(
  '/',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.ACCOUNTANT, RoleName.OPERATOR),
  asyncHandler(async (req, res) => {
    return sendSuccess(res, await fuelService.listFuelRecords(req.query as Record<string, unknown>));
  }),
);

router.post(
  '/',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.OPERATOR),
  uploadFuelReceipt.single('receipt'),
  validate({ body: createFuelRecordSchema }),
  asyncHandler(async (req, res) => {
    const receiptPath = req.file ? toRelativeUploadPath(req.file.path) : null;
    const record = await fuelService.createFuelRecord(req.body, receiptPath);
    return sendCreated(res, record, 'Fuel refill recorded');
  }),
);

export default router;
