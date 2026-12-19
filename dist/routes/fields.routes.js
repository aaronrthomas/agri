"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const enums_1 = require("../types/enums");
const farmer_service_1 = require("../services/farmer.service");
const auth_middleware_1 = require("../middleware/auth.middleware");
const validate_middleware_1 = require("../middleware/validate.middleware");
const farmer_validator_1 = require("../validators/farmer.validator");
const date_1 = require("../utils/date");
const response_1 = require("../utils/response");
const router = (0, express_1.Router)();
router.use(auth_middleware_1.authenticate);
router.get('/', (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendSuccess)(res, await farmer_service_1.farmerService.listFields(req.query));
}));
router.get('/:id', (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendSuccess)(res, await farmer_service_1.farmerService.getFieldById(req.params.id));
}));
router.post('/', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER), (0, validate_middleware_1.validate)({ body: farmer_validator_1.createFieldSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendCreated)(res, await farmer_service_1.farmerService.createField(req.body), 'Field added and stored in acres');
}));
router.patch('/:id', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER), (0, validate_middleware_1.validate)({ body: farmer_validator_1.updateFieldSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendSuccess)(res, await farmer_service_1.farmerService.updateField(req.params.id, req.body));
}));
router.delete('/:id', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER), (0, date_1.asyncHandler)(async (req, res) => {
    await farmer_service_1.farmerService.deleteField(req.params.id);
    return (0, response_1.sendSuccess)(res, null, 'Field deleted');
}));
exports.default = router;
//# sourceMappingURL=fields.routes.js.map