"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const enums_1 = require("../types/enums");
const analytics_service_1 = require("../services/analytics.service");
const auth_middleware_1 = require("../middleware/auth.middleware");
const validate_middleware_1 = require("../middleware/validate.middleware");
const management_validator_1 = require("../validators/management.validator");
const date_1 = require("../utils/date");
const response_1 = require("../utils/response");
const router = (0, express_1.Router)();
router.use(auth_middleware_1.authenticate);
router.use((0, auth_middleware_1.authorize)(enums_1.RoleName.ADMIN, enums_1.RoleName.ACCOUNTANT));
router.get('/', (0, date_1.asyncHandler)(async (_req, res) => {
    return (0, response_1.sendSuccess)(res, await analytics_service_1.subsidyService.listClaims());
}));
router.post('/', (0, validate_middleware_1.validate)({ body: management_validator_1.createSubsidySchema }), (0, date_1.asyncHandler)(async (req, res) => {
    const claim = await analytics_service_1.subsidyService.createClaim(req.body, req.user.id);
    return (0, response_1.sendCreated)(res, claim, 'Subsidy claim created');
}));
router.patch('/:id', (0, validate_middleware_1.validate)({ body: management_validator_1.updateSubsidySchema }), (0, date_1.asyncHandler)(async (req, res) => {
    return (0, response_1.sendSuccess)(res, await analytics_service_1.subsidyService.updateClaim(req.params.id, req.body), 'Subsidy claim updated');
}));
exports.default = router;
//# sourceMappingURL=subsidies.routes.js.map