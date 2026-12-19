"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const enums_1 = require("../types/enums");
const billing_service_1 = require("../services/billing.service");
const auth_middleware_1 = require("../middleware/auth.middleware");
const validate_middleware_1 = require("../middleware/validate.middleware");
const finance_validator_1 = require("../validators/finance.validator");
const date_1 = require("../utils/date");
const response_1 = require("../utils/response");
const router = (0, express_1.Router)();
router.use(auth_middleware_1.authenticate);
router.get('/overdue', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.ACCOUNTANT), (0, date_1.asyncHandler)(async (_req, res) => {
    return (0, response_1.sendSuccess)(res, await billing_service_1.toolRentalService.listOverdue());
}));
router.get('/', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.ACCOUNTANT), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendSuccess)(res, await billing_service_1.toolRentalService.listRentals(req.query));
}));
router.post('/checkout', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER), (0, validate_middleware_1.validate)({ body: finance_validator_1.checkoutToolSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    const rental = await billing_service_1.toolRentalService.checkoutTool(req.body, req.user.id);
    return (0, response_1.sendCreated)(res, rental, 'Tool checked out successfully');
}));
router.post('/:id/return', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER), (0, validate_middleware_1.validate)({ body: finance_validator_1.returnToolSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    const result = await billing_service_1.toolRentalService.returnTool(req.params.id, req.body, req.user.id);
    return (0, response_1.sendSuccess)(res, result, 'Tool returned and deposit reconciled');
}));
exports.default = router;
//# sourceMappingURL=toolRentals.routes.js.map