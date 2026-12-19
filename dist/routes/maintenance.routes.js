"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const enums_1 = require("../types/enums");
const maintenance_service_1 = require("../services/maintenance.service");
const auth_middleware_1 = require("../middleware/auth.middleware");
const validate_middleware_1 = require("../middleware/validate.middleware");
const management_validator_1 = require("../validators/management.validator");
const date_1 = require("../utils/date");
const response_1 = require("../utils/response");
const router = (0, express_1.Router)();
router.use(auth_middleware_1.authenticate);
router.get('/service-due', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER), (0, date_1.asyncHandler)(async (_req, res) => {
    return (0, response_1.sendSuccess)(res, await maintenance_service_1.maintenanceService.getServiceDueAlerts());
}));
router.get('/', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.ACCOUNTANT), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendSuccess)(res, await maintenance_service_1.maintenanceService.listRecords(req.query));
}));
router.post('/', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.OPERATOR), (0, validate_middleware_1.validate)({ body: management_validator_1.createMaintenanceSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    const record = await maintenance_service_1.maintenanceService.createRecord(req.body, req.user.id);
    return (0, response_1.sendCreated)(res, record, 'Maintenance record created');
}));
router.patch('/:id', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER), (0, validate_middleware_1.validate)({ body: management_validator_1.updateMaintenanceSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendSuccess)(res, await maintenance_service_1.maintenanceService.updateRecord(req.params.id, req.body, req.user.id));
}));
router.post('/:id/parts', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER), (0, validate_middleware_1.validate)({ body: management_validator_1.useSparePartSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    const usage = await maintenance_service_1.maintenanceService.recordSparePartUsage(req.params.id, req.body, req.user.id);
    return (0, response_1.sendCreated)(res, usage, 'Spare part usage recorded and stock deducted');
}));
exports.default = router;
//# sourceMappingURL=maintenance.routes.js.map