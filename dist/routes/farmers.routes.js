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
// Villages & Travel Times
router.get('/villages', (0, date_1.asyncHandler)(async (_req, res) => {
    return (0, response_1.sendSuccess)(res, await farmer_service_1.farmerService.listVillages());
}));
router.post('/villages', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER), (0, validate_middleware_1.validate)({ body: farmer_validator_1.createVillageSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendCreated)(res, await farmer_service_1.farmerService.createVillage(req.body, req.user.id), 'Village created');
}));
router.patch('/villages/:id', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER), (0, validate_middleware_1.validate)({ body: farmer_validator_1.updateVillageSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendSuccess)(res, await farmer_service_1.farmerService.updateVillage(req.params.id, req.body, req.user.id));
}));
router.get('/travel-times', (0, date_1.asyncHandler)(async (_req, res) => {
    return (0, response_1.sendSuccess)(res, await farmer_service_1.farmerService.listTravelTimes());
}));
router.post('/travel-times', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER), (0, validate_middleware_1.validate)({ body: farmer_validator_1.upsertTravelTimeSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendSuccess)(res, await farmer_service_1.farmerService.upsertTravelTime(req.body), 'Travel time saved');
}));
// Farmer Groups
router.get('/groups', (0, date_1.asyncHandler)(async (_req, res) => {
    return (0, response_1.sendSuccess)(res, await farmer_service_1.farmerService.listFarmerGroups());
}));
router.post('/groups', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER), (0, validate_middleware_1.validate)({ body: farmer_validator_1.createFarmerGroupSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendCreated)(res, await farmer_service_1.farmerService.createFarmerGroup(req.body), 'Farmer group created');
}));
// Farmers
router.get('/', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.ACCOUNTANT, enums_1.RoleName.OPERATOR), (0, date_1.asyncHandler)(async (req, res) => {
    const result = await farmer_service_1.farmerService.listFarmers(req.query);
    return (0, response_1.sendPaginated)(res, result.items, result.total, result.page, result.limit);
}));
router.get('/:id', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.ACCOUNTANT, enums_1.RoleName.OPERATOR), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendSuccess)(res, await farmer_service_1.farmerService.getFarmerById(req.params.id));
}));
router.post('/', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER), (0, validate_middleware_1.validate)({ body: farmer_validator_1.createFarmerSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendCreated)(res, await farmer_service_1.farmerService.createFarmer(req.body, req.user.id), 'Farmer registered');
}));
router.patch('/:id', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER), (0, validate_middleware_1.validate)({ body: farmer_validator_1.updateFarmerSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendSuccess)(res, await farmer_service_1.farmerService.updateFarmer(req.params.id, req.body, req.user.id));
}));
router.get('/:id/history', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.ACCOUNTANT), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendSuccess)(res, await farmer_service_1.farmerService.getFarmerHistory(req.params.id));
}));
router.get('/:id/ledger', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.ACCOUNTANT), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendSuccess)(res, await farmer_service_1.farmerService.getFarmerLedger(req.params.id));
}));
exports.default = router;
//# sourceMappingURL=farmers.routes.js.map