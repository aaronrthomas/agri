import { Router } from 'express';
import { ConfirmationStatus, RoleName } from '../types/enums';
import { jobService } from '../services/job.service';
import { billingService } from '../services/billing.service';
import { authenticate, authorize } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { toRelativeUploadPath, uploadJobPhotos } from '../middleware/upload.middleware';
import {
  farmerConfirmationSchema,
  startJobSchema,
  submitJobSchema,
  updateJobSchema,
} from '../validators/operations.validator';
import { asyncHandler } from '../utils/date';
import { BadRequestError } from '../utils/errors';
import { sendSuccess } from '../utils/response';

const router = Router();
router.use(authenticate);

router.get(
  '/',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.OPERATOR, RoleName.ACCOUNTANT),
  asyncHandler(async (req, res) => {
    const jobs = await jobService.listJobs(req.query as Record<string, unknown>, req.user!);
    return sendSuccess(res, jobs);
  }),
);

router.get(
  '/:id',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.OPERATOR, RoleName.ACCOUNTANT),
  asyncHandler(async (req, res) => {
    const job = await jobService.getJobById(req.params.id, req.user!);
    return sendSuccess(res, job);
  }),
);

router.patch(
  '/:id',
  authorize(RoleName.ADMIN, RoleName.MANAGER),
  validate({ body: updateJobSchema }),
  asyncHandler(async (req, res) => {
    return sendSuccess(res, await jobService.correctJob(req.params.id, req.body, req.user!.id), 'Job updated');
  }),
);

router.post(
  '/:id/start',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.OPERATOR),
  validate({ body: startJobSchema }),
  asyncHandler(async (req, res) => {
    const job = await jobService.startJob(req.params.id, req.body, req.user!);
    return sendSuccess(res, job, 'Job started');
  }),
);

router.post(
  '/:id/submit',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.OPERATOR),
  validate({ body: submitJobSchema }),
  asyncHandler(async (req, res) => {
    const job = await jobService.submitJob(req.params.id, req.body, req.user!);
    return sendSuccess(res, job, 'Job submitted for farmer confirmation and ready for billing');
  }),
);

router.post(
  '/:id/photos',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.OPERATOR),
  uploadJobPhotos.array('photos', 10),
  asyncHandler(async (req, res) => {
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    if (files.length === 0) throw new BadRequestError('At least one photo file is required under field "photos"');

    const normalized = files.map((f) => ({
      path: toRelativeUploadPath(f.path),
      originalname: f.originalname,
      mimetype: f.mimetype,
      size: f.size,
    }));
    const photos = await jobService.addPhotos(req.params.id, normalized, req.body.caption, req.user!.id);
    return sendSuccess(res, photos, 'Completion photographs uploaded', 201);
  }),
);

router.post(
  '/:id/confirm',
  authorize(RoleName.ADMIN, RoleName.MANAGER, RoleName.OPERATOR),
  validate({ body: farmerConfirmationSchema }),
  asyncHandler(async (req, res) => {
    const result = await jobService.recordFarmerConfirmation(req.params.id, req.body, req.user!.id);
    let invoice = null;
    if (req.body.status === ConfirmationStatus.APPROVED && req.body.autoGenerateInvoice) {
      try {
        invoice = await billingService.generateInvoiceFromJob({ jobId: req.params.id }, req.user!.id);
      } catch {
        // Invoice may already exist or require manual review; confirmation stays committed
      }
    }
    return sendSuccess(res, { ...result, invoice }, 'Farmer confirmation recorded');
  }),
);

export default router;
