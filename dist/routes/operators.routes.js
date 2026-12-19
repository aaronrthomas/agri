"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const enums_1 = require("../types/enums");
const operator_service_1 = require("../services/operator.service");
const auth_middleware_1 = require("../middleware/auth.middleware");
const validate_middleware_1 = require("../middleware/validate.middleware");
const equipment_validator_1 = require("../validators/equipment.validator");
const date_1 = require("../utils/date");
const response_1 = require("../utils/response");
const router = (0, express_1.Router)();
router.use(auth_middleware_1.authenticate);
router.get('/payments/report', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.ACCOUNTANT), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendSuccess)(res, await operator_service_1.operatorService.getOperatorPaymentReport({
        startDate: req.query.startDate,
        endDate: req.query.endDate,
    }));
}));
router.post('/payments', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.ACCOUNTANT), (0, validate_middleware_1.validate)({ body: equipment_validator_1.createOperatorPaymentSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendCreated)(res, await operator_service_1.operatorService.createOperatorPayment(req.body, req.user.id), 'Operator payment processed');
}));
router.get('/', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.ACCOUNTANT), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendSuccess)(res, await operator_service_1.operatorService.listOperators(req.query));
}));
router.get('/:id', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.ACCOUNTANT, enums_1.RoleName.OPERATOR), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendSuccess)(res, await operator_service_1.operatorService.getOperatorById(req.params.id));
}));
router.post('/', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER), (0, validate_middleware_1.validate)({ body: equipment_validator_1.createOperatorSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendCreated)(res, await operator_service_1.operatorService.createOperator(req.body, req.user.id), 'Operator created');
}));
router.patch('/:id', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER), (0, validate_middleware_1.validate)({ body: equipment_validator_1.updateOperatorSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendSuccess)(res, await operator_service_1.operatorService.updateOperator(req.params.id, req.body, req.user.id));
}));
router.get('/:id/jobs', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.OPERATOR), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendSuccess)(res, await operator_service_1.operatorService.getOperatorJobHistory(req.params.id));
}));
exports.default = router;
//# sourceMappingURL=operators.routes.js.map