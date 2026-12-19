"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const enums_1 = require("../types/enums");
const job_service_1 = require("../services/job.service");
const billing_service_1 = require("../services/billing.service");
const auth_middleware_1 = require("../middleware/auth.middleware");
const validate_middleware_1 = require("../middleware/validate.middleware");
const upload_middleware_1 = require("../middleware/upload.middleware");
const operations_validator_1 = require("../validators/operations.validator");
const date_1 = require("../utils/date");
const errors_1 = require("../utils/errors");
const response_1 = require("../utils/response");
const router = (0, express_1.Router)();
router.use(auth_middleware_1.authenticate);
router.get('/', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.OPERATOR, enums_1.RoleName.ACCOUNTANT), (0, date_1.asyncHandler)(async (req, res) => {
    const jobs = await job_service_1.jobService.listJobs(req.query, req.user);
    return (0, response_1.sendSuccess)(res, jobs);
}));
router.get('/:id', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.OPERATOR, enums_1.RoleName.ACCOUNTANT), (0, date_1.asyncHandler)(async (req, res) => {
    const job = await job_service_1.jobService.getJobById(req.params.id, req.user);
    return (0, response_1.sendSuccess)(res, job);
}));
router.post('/:id/start', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.OPERATOR), (0, validate_middleware_1.validate)({ body: operations_validator_1.startJobSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    const job = await job_service_1.jobService.startJob(req.params.id, req.body, req.user);
    return (0, response_1.sendSuccess)(res, job, 'Job started');
}));
router.post('/:id/submit', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.OPERATOR), (0, validate_middleware_1.validate)({ body: operations_validator_1.submitJobSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    const job = await job_service_1.jobService.submitJob(req.params.id, req.body, req.user);
    return (0, response_1.sendSuccess)(res, job, 'Job submitted for farmer confirmation and ready for billing');
}));
router.post('/:id/photos', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.OPERATOR), upload_middleware_1.uploadJobPhotos.array('photos', 10), (0, date_1.asyncHandler)(async (req, res) => {
    const files = req.files ?? [];
    if (files.length === 0)
        throw new errors_1.BadRequestError('At least one photo file is required under field "photos"');
    const normalized = files.map((f) => ({
        path: (0, upload_middleware_1.toRelativeUploadPath)(f.path),
        originalname: f.originalname,
        mimetype: f.mimetype,
        size: f.size,
    }));
    const photos = await job_service_1.jobService.addPhotos(req.params.id, normalized, req.body.caption, req.user.id);
    return (0, response_1.sendSuccess)(res, photos, 'Completion photographs uploaded', 201);
}));
router.post('/:id/confirm', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.OPERATOR), (0, validate_middleware_1.validate)({ body: operations_validator_1.farmerConfirmationSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    const result = await job_service_1.jobService.recordFarmerConfirmation(req.params.id, req.body, req.user.id);
    let invoice = null;
    if (req.body.status === enums_1.ConfirmationStatus.APPROVED && req.body.autoGenerateInvoice) {
        try {
            invoice = await billing_service_1.billingService.generateInvoiceFromJob({ jobId: req.params.id }, req.user.id);
        }
        catch {
            // Invoice may already exist or require manual review; confirmation stays committed
        }
    }
    return (0, response_1.sendSuccess)(res, { ...result, invoice }, 'Farmer confirmation recorded');
}));
exports.default = router;
//# sourceMappingURL=jobs.routes.js.map