"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const enums_1 = require("../types/enums");
const auth_service_1 = require("../services/auth.service");
const auth_middleware_1 = require("../middleware/auth.middleware");
const validate_middleware_1 = require("../middleware/validate.middleware");
const rateLimit_middleware_1 = require("../middleware/rateLimit.middleware");
const auth_validator_1 = require("../validators/auth.validator");
const date_1 = require("../utils/date");
const response_1 = require("../utils/response");
const router = (0, express_1.Router)();
router.post('/login', rateLimit_middleware_1.authRateLimiter, (0, validate_middleware_1.validate)({ body: auth_validator_1.loginSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    const result = await auth_service_1.authService.login(req.body.username, req.body.password, {
        ip: req.ip,
        ua: req.headers['user-agent'],
    });
    return (0, response_1.sendSuccess)(res, result, 'Login successful');
}));
router.post('/logout', auth_middleware_1.authenticate, (0, date_1.asyncHandler)(async (req, res) => {
    await auth_service_1.authService.logout(req.user.jti, req.user.id, req.user.tokenExp);
    return (0, response_1.sendSuccess)(res, null, 'Logged out successfully');
}));
router.get('/me', auth_middleware_1.authenticate, (0, date_1.asyncHandler)(async (req, res) => {
    const profile = await auth_service_1.authService.getProfile(req.user.id);
    return (0, response_1.sendSuccess)(res, profile);
}));
router.post('/change-password', auth_middleware_1.authenticate, (0, validate_middleware_1.validate)({ body: auth_validator_1.changePasswordSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    await auth_service_1.authService.changePassword(req.user.id, req.body.currentPassword, req.body.newPassword);
    return (0, response_1.sendSuccess)(res, null, 'Password changed successfully');
}));
router.get('/roles', auth_middleware_1.authenticate, (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER), (0, date_1.asyncHandler)(async (_req, res) => {
    const roles = await auth_service_1.authService.listRoles();
    return (0, response_1.sendSuccess)(res, roles);
}));
router.get('/users', auth_middleware_1.authenticate, (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN), (0, date_1.asyncHandler)(async (_req, res) => {
    const users = await auth_service_1.authService.listUsers();
    return (0, response_1.sendSuccess)(res, users);
}));
router.post('/users', auth_middleware_1.authenticate, (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN), (0, validate_middleware_1.validate)({ body: auth_validator_1.createUserSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    const user = await auth_service_1.authService.createUser(req.body, req.user.id);
    return (0, response_1.sendCreated)(res, user, 'User created successfully');
}));
router.patch('/users/:id', auth_middleware_1.authenticate, (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN), (0, validate_middleware_1.validate)({ body: auth_validator_1.updateUserSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    const user = await auth_service_1.authService.updateUser(req.params.id, req.body, req.user.id);
    return (0, response_1.sendSuccess)(res, user, 'User updated successfully');
}));
router.post('/users/:id/reset-password', auth_middleware_1.authenticate, (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN), (0, validate_middleware_1.validate)({ body: auth_validator_1.adminResetPasswordSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    await auth_service_1.authService.adminResetPassword(req.params.id, req.body.newPassword, req.user.id);
    return (0, response_1.sendSuccess)(res, null, 'Password reset successfully');
}));
exports.default = router;
//# sourceMappingURL=auth.routes.js.map