"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const express_1 = require("express");
const enums_1 = require("../types/enums");
const billing_service_1 = require("../services/billing.service");
const auth_middleware_1 = require("../middleware/auth.middleware");
const validate_middleware_1 = require("../middleware/validate.middleware");
const finance_validator_1 = require("../validators/finance.validator");
const date_1 = require("../utils/date");
const errors_1 = require("../utils/errors");
const response_1 = require("../utils/response");
const router = (0, express_1.Router)();
router.use(auth_middleware_1.authenticate);
router.get('/', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.ACCOUNTANT), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendSuccess)(res, await billing_service_1.billingService.listInvoices(req.query));
}));
router.get('/:id', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.ACCOUNTANT), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendSuccess)(res, await billing_service_1.billingService.getInvoiceById(req.params.id));
}));
router.post('/from-job', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.ACCOUNTANT), (0, validate_middleware_1.validate)({ body: finance_validator_1.generateJobInvoiceSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    const invoice = await billing_service_1.billingService.generateInvoiceFromJob(req.body, req.user.id);
    return (0, response_1.sendCreated)(res, invoice, 'Invoice generated from job measurements');
}));
router.get('/:id/pdf', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.ACCOUNTANT), (0, date_1.asyncHandler)(async (req, res) => {
    const relPath = await billing_service_1.billingService.generateInvoicePdfFile(req.params.id);
    const absPath = path_1.default.resolve(process.cwd(), relPath);
    if (!fs_1.default.existsSync(absPath))
        throw new errors_1.NotFoundError('Generated PDF not found');
    return res.download(absPath, path_1.default.basename(absPath));
}));
exports.default = router;
//# sourceMappingURL=invoices.routes.js.map