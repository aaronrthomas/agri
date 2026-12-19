"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const enums_1 = require("../types/enums");
const fuel_service_1 = require("../services/fuel.service");
const auth_middleware_1 = require("../middleware/auth.middleware");
const validate_middleware_1 = require("../middleware/validate.middleware");
const upload_middleware_1 = require("../middleware/upload.middleware");
const operations_validator_1 = require("../validators/operations.validator");
const date_1 = require("../utils/date");
const response_1 = require("../utils/response");
const router = (0, express_1.Router)();
router.use(auth_middleware_1.authenticate);
router.get('/report', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.ACCOUNTANT), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendSuccess)(res, await fuel_service_1.fuelService.getEquipmentFuelReport({
        startDate: req.query.startDate,
        endDate: req.query.endDate,
    }));
}));
router.get('/job/:jobId', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.ACCOUNTANT, enums_1.RoleName.OPERATOR), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendSuccess)(res, await fuel_service_1.fuelService.getFuelCostByJob(req.params.jobId));
}));
router.get('/', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.ACCOUNTANT, enums_1.RoleName.OPERATOR), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendSuccess)(res, await fuel_service_1.fuelService.listFuelRecords(req.query));
}));
router.post('/', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.OPERATOR), upload_middleware_1.uploadFuelReceipt.single('receipt'), (0, validate_middleware_1.validate)({ body: operations_validator_1.createFuelRecordSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    const receiptPath = req.file ? (0, upload_middleware_1.toRelativeUploadPath)(req.file.path) : null;
    const record = await fuel_service_1.fuelService.createFuelRecord(req.body, receiptPath);
    return (0, response_1.sendCreated)(res, record, 'Fuel refill recorded');
}));
exports.default = router;
//# sourceMappingURL=fuel.routes.js.map