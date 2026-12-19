"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const enums_1 = require("../types/enums");
const analytics_service_1 = require("../services/analytics.service");
const auth_middleware_1 = require("../middleware/auth.middleware");
const date_1 = require("../utils/date");
const response_1 = require("../utils/response");
const router = (0, express_1.Router)();
router.use(auth_middleware_1.authenticate);
router.use((0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.ACCOUNTANT));
router.get('/machines', (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendSuccess)(res, await analytics_service_1.analyticsService.getMachineAnalytics({
        preset: req.query.preset,
        startDate: req.query.startDate,
        endDate: req.query.endDate,
    }));
}));
router.get('/villages', (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendSuccess)(res, await analytics_service_1.analyticsService.getVillageAnalytics({
        preset: req.query.preset,
        startDate: req.query.startDate,
        endDate: req.query.endDate,
    }));
}));
router.get('/farmer-balances', (0, date_1.asyncHandler)(async (_req, res) => {
    return (0, response_1.sendSuccess)(res, await analytics_service_1.analyticsService.getFarmerBalancesReport());
}));
router.get('/operators', (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendSuccess)(res, await analytics_service_1.analyticsService.getOperatorHoursReport({
        preset: req.query.preset,
        startDate: req.query.startDate,
        endDate: req.query.endDate,
    }));
}));
router.get('/revenue/monthly', (0, date_1.asyncHandler)(async (req, res) => {
    const year = req.query.year ? Number(req.query.year) : undefined;
    return (0, response_1.sendSuccess)(res, await analytics_service_1.analyticsService.getMonthlyRevenueReport(year));
}));
router.get('/revenue/seasonal', (0, date_1.asyncHandler)(async (_req, res) => {
    return (0, response_1.sendSuccess)(res, await analytics_service_1.analyticsService.getSeasonalRevenueReport());
}));
exports.default = router;
//# sourceMappingURL=reports.routes.js.map