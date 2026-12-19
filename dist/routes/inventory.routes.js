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
router.get('/low-stock', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER), (0, date_1.asyncHandler)(async (_req, res) => {
    return (0, response_1.sendSuccess)(res, await maintenance_service_1.inventoryService.listSpareParts(true));
}));
router.get('/', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.ACCOUNTANT), (0, date_1.asyncHandler)(async (req, res) => {
    const lowStockOnly = req.query.lowStockOnly === 'true';
    return (0, response_1.sendSuccess)(res, await maintenance_service_1.inventoryService.listSpareParts(lowStockOnly));
}));
router.post('/', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER), (0, validate_middleware_1.validate)({ body: management_validator_1.createSparePartSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendCreated)(res, await maintenance_service_1.inventoryService.createSparePart(req.body), 'Spare part added');
}));
router.post('/:id/adjust', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER), (0, validate_middleware_1.validate)({ body: management_validator_1.adjustStockSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    const result = await maintenance_service_1.inventoryService.adjustStock(req.params.id, req.body.delta, req.body.unitCost, req.body.reason, req.user.id);
    return (0, response_1.sendSuccess)(res, result, 'Stock adjusted');
}));
exports.default = router;
//# sourceMappingURL=inventory.routes.js.map