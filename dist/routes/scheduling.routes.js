"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const enums_1 = require("../types/enums");
const scheduling_service_1 = require("../services/scheduling.service");
const auth_middleware_1 = require("../middleware/auth.middleware");
const validate_middleware_1 = require("../middleware/validate.middleware");
const operations_validator_1 = require("../validators/operations.validator");
const date_1 = require("../utils/date");
const errors_1 = require("../utils/errors");
const response_1 = require("../utils/response");
const router = (0, express_1.Router)();
router.use(auth_middleware_1.authenticate);
router.get('/availability', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER), (0, date_1.asyncHandler)(async (req, res) => {
    const startTimeStr = req.query.startTime;
    const endTimeStr = req.query.endTime;
    if (!startTimeStr || !endTimeStr) {
        throw new errors_1.BadRequestError('startTime and endTime ISO query parameters are required');
    }
    const result = await scheduling_service_1.schedulingService.checkAvailability({
        equipmentId: req.query.equipmentId,
        operatorId: req.query.operatorId,
        villageId: req.query.villageId,
        startTime: new Date(startTimeStr),
        endTime: new Date(endTimeStr),
    });
    return (0, response_1.sendSuccess)(res, result);
}));
router.get('/calendar', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.ACCOUNTANT, enums_1.RoleName.OPERATOR), (0, date_1.asyncHandler)(async (req, res) => {
    const result = await scheduling_service_1.schedulingService.getSchedule({
        view: req.query.view,
        startDate: req.query.startDate,
        endDate: req.query.endDate,
    });
    return (0, response_1.sendSuccess)(res, result);
}));
router.post('/allocate', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER), (0, validate_middleware_1.validate)({ body: operations_validator_1.allocateBookingSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    const result = await scheduling_service_1.schedulingService.allocateBooking(req.body, req.user.id);
    return (0, response_1.sendCreated)(res, result, 'Equipment and operator allocated successfully');
}));
router.patch('/allocations/:id/reschedule', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER), (0, validate_middleware_1.validate)({ body: operations_validator_1.rescheduleAllocationSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    const result = await scheduling_service_1.schedulingService.rescheduleAllocation(req.params.id, req.body, req.user.id);
    return (0, response_1.sendSuccess)(res, result, 'Allocation rescheduled successfully');
}));
exports.default = router;
//# sourceMappingURL=scheduling.routes.js.map