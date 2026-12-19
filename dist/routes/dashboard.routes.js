"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const enums_1 = require("../types/enums");
const analytics_service_1 = require("../services/analytics.service");
const settings_service_1 = require("../services/settings.service");
const auth_middleware_1 = require("../middleware/auth.middleware");
const validate_middleware_1 = require("../middleware/validate.middleware");
const management_validator_1 = require("../validators/management.validator");
const date_1 = require("../utils/date");
const response_1 = require("../utils/response");
const router = (0, express_1.Router)();
router.use(auth_middleware_1.authenticate);
router.get('/stats', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.ACCOUNTANT), (0, date_1.asyncHandler)(async (req, res) => {
    const stats = await analytics_service_1.analyticsService.getDashboardStats({
        preset: req.query.preset,
        startDate: req.query.startDate,
        endDate: req.query.endDate,
    });
    return (0, response_1.sendSuccess)(res, stats);
}));
router.get('/settings', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER), (0, date_1.asyncHandler)(async (_req, res) => {
    return (0, response_1.sendSuccess)(res, await settings_service_1.settingsService.listAll());
}));
router.put('/settings/:key', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN), (0, validate_middleware_1.validate)({ body: management_validator_1.updateSettingSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    const updated = await settings_service_1.settingsService.upsert(req.params.key, req.body.value, req.body.description, req.body.category);
    return (0, response_1.sendSuccess)(res, updated, 'Configuration setting updated');
}));
exports.default = router;
//# sourceMappingURL=dashboard.routes.js.map