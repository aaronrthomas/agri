"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const enums_1 = require("../types/enums");
const booking_service_1 = require("../services/booking.service");
const auth_middleware_1 = require("../middleware/auth.middleware");
const validate_middleware_1 = require("../middleware/validate.middleware");
const operations_validator_1 = require("../validators/operations.validator");
const date_1 = require("../utils/date");
const response_1 = require("../utils/response");
const router = (0, express_1.Router)();
router.use(auth_middleware_1.authenticate);
// Rental Services & Rate Cards
router.get('/services', (0, date_1.asyncHandler)(async (_req, res) => {
    return (0, response_1.sendSuccess)(res, await booking_service_1.bookingService.listServices());
}));
router.get('/rate-cards', (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendSuccess)(res, await booking_service_1.bookingService.listRateCards(req.query.rentalServiceId));
}));
router.post('/rate-cards', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER), (0, validate_middleware_1.validate)({ body: operations_validator_1.createRateCardSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendCreated)(res, await booking_service_1.bookingService.createRateCard(req.body, req.user.id), 'Rate card created');
}));
// Bookings
router.get('/upcoming', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.ACCOUNTANT), (0, date_1.asyncHandler)(async (_req, res) => {
    return (0, response_1.sendSuccess)(res, await booking_service_1.bookingService.getUpcomingBookings());
}));
router.get('/pending', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER), (0, date_1.asyncHandler)(async (_req, res) => {
    return (0, response_1.sendSuccess)(res, await booking_service_1.bookingService.getPendingBookings());
}));
router.get('/', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.ACCOUNTANT), (0, date_1.asyncHandler)(async (req, res) => {
    const result = await booking_service_1.bookingService.listBookings(req.query);
    return (0, response_1.sendPaginated)(res, result.items, result.total, result.page, result.limit);
}));
router.get('/:id', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.ACCOUNTANT, enums_1.RoleName.OPERATOR), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendSuccess)(res, await booking_service_1.bookingService.getBookingById(req.params.id));
}));
router.post('/', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER), (0, validate_middleware_1.validate)({ body: operations_validator_1.createBookingSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendCreated)(res, await booking_service_1.bookingService.createBooking(req.body, req.user.id), 'Booking created');
}));
router.patch('/:id', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER), (0, validate_middleware_1.validate)({ body: operations_validator_1.updateBookingSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendSuccess)(res, await booking_service_1.bookingService.updateBooking(req.params.id, req.body, req.user.id));
}));
router.post('/:id/override-priority', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER), (0, validate_middleware_1.validate)({ body: operations_validator_1.overridePrioritySchema }), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendSuccess)(res, await booking_service_1.bookingService.overridePriority(req.params.id, req.body.priorityScore, req.body.reason, req.user.id), 'Booking priority overridden with audit log');
}));
router.post('/:id/cancel', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER), (0, validate_middleware_1.validate)({ body: operations_validator_1.cancelBookingSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendSuccess)(res, await booking_service_1.bookingService.cancelBooking(req.params.id, req.body.reason, req.user.id), 'Booking cancelled');
}));
exports.default = router;
//# sourceMappingURL=bookings.routes.js.map