"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const enums_1 = require("../types/enums");
const equipment_service_1 = require("../services/equipment.service");
const auth_middleware_1 = require("../middleware/auth.middleware");
const validate_middleware_1 = require("../middleware/validate.middleware");
const equipment_validator_1 = require("../validators/equipment.validator");
const date_1 = require("../utils/date");
const response_1 = require("../utils/response");
const router = (0, express_1.Router)();
router.use(auth_middleware_1.authenticate);
router.get('/categories', (0, date_1.asyncHandler)(async (_req, res) => {
    return (0, response_1.sendSuccess)(res, await equipment_service_1.equipmentService.listCategories());
}));
router.get('/', (0, date_1.asyncHandler)(async (req, res) => {
    const result = await equipment_service_1.equipmentService.listEquipment(req.query);
    return (0, response_1.sendPaginated)(res, result.items, result.total, result.page, result.limit);
}));
router.get('/:id', (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendSuccess)(res, await equipment_service_1.equipmentService.getEquipmentById(req.params.id));
}));
router.post('/', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER), (0, validate_middleware_1.validate)({ body: equipment_validator_1.createEquipmentSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendCreated)(res, await equipment_service_1.equipmentService.createEquipment(req.body, req.user.id), 'Equipment registered');
}));
router.patch('/:id', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER), (0, validate_middleware_1.validate)({ body: equipment_validator_1.updateEquipmentSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendSuccess)(res, await equipment_service_1.equipmentService.updateEquipment(req.params.id, req.body, req.user.id));
}));
router.get('/:id/history', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.ACCOUNTANT), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendSuccess)(res, await equipment_service_1.equipmentService.getEquipmentHistory(req.params.id));
}));
exports.default = router;
//# sourceMappingURL=equipment.routes.js.map