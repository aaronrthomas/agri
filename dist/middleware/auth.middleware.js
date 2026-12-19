"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.authenticate = authenticate;
exports.authorize = authorize;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const env_1 = require("../config/env");
const db_1 = require("../config/db");
const errors_1 = require("../utils/errors");
async function authenticate(req, _res, next) {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            throw new errors_1.UnauthorizedError('Missing or invalid Authorization header');
        }
        const token = authHeader.slice(7).trim();
        if (!token) {
            throw new errors_1.UnauthorizedError('Access token is empty');
        }
        let payload;
        try {
            payload = jsonwebtoken_1.default.verify(token, env_1.env.JWT_ACCESS_SECRET, {
                issuer: env_1.env.JWT_ISSUER,
            });
        }
        catch {
            throw new errors_1.UnauthorizedError('Invalid or expired access token');
        }
        if (!payload.jti || !payload.sub) {
            throw new errors_1.UnauthorizedError('Malformed access token');
        }
        // Check server-side logout revocation list
        const revoked = await (0, db_1.queryOne)('SELECT 1 FROM revoked_tokens WHERE jti = $1', [payload.jti]);
        if (revoked) {
            throw new errors_1.UnauthorizedError('Token has been revoked. Please login again.');
        }
        // Ensure user still exists and is active
        const user = await (0, db_1.queryOne)(`SELECT u.id, u.username, u.full_name, u.is_active, r.name AS role_name, o.id AS operator_id
       FROM users u
       JOIN roles r ON r.id = u.role_id
       LEFT JOIN operators o ON o.user_id = u.id
       WHERE u.id = $1`, [payload.sub]);
        if (!user || !user.is_active) {
            throw new errors_1.UnauthorizedError('User account is inactive or no longer exists');
        }
        req.user = {
            id: user.id,
            username: user.username,
            fullName: user.full_name,
            role: user.role_name,
            jti: payload.jti,
            tokenExp: payload.exp,
            operatorId: user.operator_id ?? null,
        };
        return next();
    }
    catch (err) {
        return next(err);
    }
}
function authorize(...allowedRoles) {
    return (req, _res, next) => {
        if (!req.user) {
            return next(new errors_1.UnauthorizedError());
        }
        if (allowedRoles.length > 0 && !allowedRoles.includes(req.user.role)) {
            return next(new errors_1.ForbiddenError(`Role ${req.user.role} is not authorized to access this resource`));
        }
        return next();
    };
}
//# sourceMappingURL=auth.middleware.js.map