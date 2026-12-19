"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const db_1 = require("../config/db");
const notification_service_1 = require("../services/notification.service");
const auth_middleware_1 = require("../middleware/auth.middleware");
const validate_middleware_1 = require("../middleware/validate.middleware");
const enums_1 = require("../types/enums");
const management_validator_1 = require("../validators/management.validator");
const alertScanner_1 = require("../jobs/alertScanner");
const date_1 = require("../utils/date");
const response_1 = require("../utils/response");
const router = (0, express_1.Router)();
router.use(auth_middleware_1.authenticate);
router.get('/', (0, date_1.asyncHandler)(async (req, res) => {
    const isPrivileged = req.user.role === enums_1.RoleName.ADMIN || req.user.role === enums_1.RoleName.MANAGER;
    const notifications = isPrivileged && req.query.all === 'true'
        ? await (0, db_1.query)('SELECT * FROM notifications ORDER BY created_at DESC LIMIT 100')
        : await (0, db_1.query)('SELECT * FROM notifications WHERE recipient_user_id = $1 ORDER BY created_at DESC LIMIT 100', [req.user.id]);
    return (0, response_1.sendSuccess)(res, notifications.rows);
}));
router.post('/', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER, enums_1.RoleName.ACCOUNTANT), (0, validate_middleware_1.validate)({ body: management_validator_1.sendNotificationSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    const n = await notification_service_1.notificationService.send(req.body);
    return (0, response_1.sendCreated)(res, n, 'Notification queued/sent');
}));
router.patch('/:id/read', (0, date_1.asyncHandler)(async (req, res) => {
    const updated = await notification_service_1.notificationService.markAsRead(req.params.id);
    return (0, response_1.sendSuccess)(res, updated, 'Notification marked as read');
}));
router.post('/scan-alerts', (0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER), (0, date_1.asyncHandler)(async (_req, res) => {
    const summary = await (0, alertScanner_1.runScheduledAlertScan)();
    return (0, response_1.sendSuccess)(res, summary, 'Alert scan completed');
}));
exports.default = router;
//# sourceMappingURL=notifications.routes.js.map