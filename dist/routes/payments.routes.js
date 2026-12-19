"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const express_1 = require("express");
const db_1 = require("../config/db");
const billing_service_1 = require("../services/billing.service");
const auth_middleware_1 = require("../middleware/auth.middleware");
const validate_middleware_1 = require("../middleware/validate.middleware");
const enums_1 = require("../types/enums");
const finance_validator_1 = require("../validators/finance.validator");
const date_1 = require("../utils/date");
const errors_1 = require("../utils/errors");
const response_1 = require("../utils/response");
const router = (0, express_1.Router)();
router.use(auth_middleware_1.authenticate);
router.get('/overdue', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.ACCOUNTANT), (0, date_1.asyncHandler)(async (_req, res) => {
    return (0, response_1.sendSuccess)(res, await billing_service_1.paymentService.getOverdueReport());
}));
router.post('/reminders/send', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.ACCOUNTANT), (0, date_1.asyncHandler)(async (_req, res) => {
    return (0, response_1.sendSuccess)(res, await billing_service_1.paymentService.sendPaymentReminders(), 'Payment reminders processed');
}));
router.get('/', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.ACCOUNTANT), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendSuccess)(res, await billing_service_1.paymentService.listPayments(req.query));
}));
router.post('/', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.ACCOUNTANT), (0, validate_middleware_1.validate)({ body: finance_validator_1.recordPaymentSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    const payment = await billing_service_1.paymentService.recordPayment(req.body, req.user.id);
    return (0, response_1.sendCreated)(res, payment, 'Payment recorded successfully');
}));
router.post('/:id/reverse', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.ACCOUNTANT), (0, validate_middleware_1.validate)({ body: finance_validator_1.reversePaymentSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    const result = await billing_service_1.paymentService.reversePayment(req.params.id, req.body.reason, req.user.id);
    return (0, response_1.sendSuccess)(res, result, 'Payment reversed with immutable audit trail');
}));
router.get('/:id/receipt', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.ACCOUNTANT), (0, date_1.asyncHandler)(async (req, res) => {
    const payment = await (0, db_1.queryOne)('SELECT receipt_pdf_path FROM payments WHERE id = $1', [req.params.id]);
    if (!payment || !payment.receipt_pdf_path) {
        throw new errors_1.NotFoundError('Payment receipt PDF not found');
    }
    const absPath = path_1.default.resolve(process.cwd(), payment.receipt_pdf_path);
    if (!fs_1.default.existsSync(absPath))
        throw new errors_1.NotFoundError('Receipt file missing on local disk');
    return res.download(absPath, path_1.default.basename(absPath));
}));
exports.default = router;
//# sourceMappingURL=payments.routes.js.map