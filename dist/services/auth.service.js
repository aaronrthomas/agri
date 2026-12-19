"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.authService = void 0;
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const crypto_1 = __importDefault(require("crypto"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const env_1 = require("../config/env");
const db_1 = require("../config/db");
const errors_1 = require("../utils/errors");
const audit_service_1 = require("./audit.service");
exports.authService = {
    async login(usernameOrMobile, password, meta) {
        const user = await (0, db_1.queryOne)(`SELECT u.id, u.username, u.full_name, u.email, u.mobile_number, u.password_hash,
              u.language, u.is_active, r.name AS role_name, r.permissions, o.id AS operator_id
       FROM users u
       JOIN roles r ON r.id = u.role_id
       LEFT JOIN operators o ON o.user_id = u.id
       WHERE u.username = $1 OR u.mobile_number = $1`, [usernameOrMobile]);
        if (!user)
            throw new errors_1.UnauthorizedError('Invalid username or password');
        if (!user.is_active)
            throw new errors_1.UnauthorizedError('Account is deactivated. Contact administrator.');
        const valid = await bcryptjs_1.default.compare(password, user.password_hash);
        if (!valid)
            throw new errors_1.UnauthorizedError('Invalid username or password');
        const jti = crypto_1.default.randomUUID();
        const token = jsonwebtoken_1.default.sign({
            sub: user.id,
            username: user.username,
            fullName: user.full_name,
            role: user.role_name,
            operatorId: user.operator_id ?? null,
            jti,
        }, env_1.env.JWT_ACCESS_SECRET, {
            expiresIn: env_1.env.JWT_ACCESS_EXPIRES_IN,
            issuer: env_1.env.JWT_ISSUER,
        });
        await (0, db_1.query)('UPDATE users SET last_login_at = NOW(), updated_at = NOW() WHERE id = $1', [user.id]);
        await audit_service_1.auditService.log({
            userId: user.id,
            action: 'LOGIN',
            entityType: 'USER',
            entityId: user.id,
            ipAddress: meta?.ip,
            userAgent: meta?.ua,
        });
        return {
            accessToken: token,
            user: {
                id: user.id,
                username: user.username,
                fullName: user.full_name,
                email: user.email,
                mobileNumber: user.mobile_number,
                role: user.role_name,
                permissions: user.permissions,
                language: user.language,
                operatorId: user.operator_id ?? null,
            },
        };
    },
    async logout(jti, userId, tokenExp) {
        await (0, db_1.query)(`INSERT INTO revoked_tokens (jti, user_id, expires_at)
       VALUES ($1, $2, $3) ON CONFLICT (jti) DO NOTHING`, [jti, userId, new Date(tokenExp * 1000)]);
        await audit_service_1.auditService.log({ userId, action: 'LOGOUT', entityType: 'USER', entityId: userId });
    },
    async getProfile(userId) {
        const user = await (0, db_1.queryOne)(`SELECT u.id, u.username, u.full_name AS "fullName", u.email, u.mobile_number AS "mobileNumber",
              u.language, u.is_active AS "isActive", u.last_login_at AS "lastLoginAt", u.created_at AS "createdAt",
              r.name AS role, r.description AS "roleDescription", r.permissions,
              o.id AS "operatorId", o.operator_code AS "operatorCode"
       FROM users u
       JOIN roles r ON r.id = u.role_id
       LEFT JOIN operators o ON o.user_id = u.id
       WHERE u.id = $1`, [userId]);
        if (!user)
            throw new errors_1.NotFoundError('User not found');
        return user;
    },
    async createUser(data, actorId) {
        const role = await (0, db_1.queryOne)('SELECT id FROM roles WHERE name = $1', [data.role]);
        if (!role)
            throw new errors_1.BadRequestError(`Role ${data.role} does not exist`);
        const dup = await (0, db_1.queryOne)(`SELECT 1 FROM users WHERE username = $1 OR mobile_number = $2 OR ($3::text IS NOT NULL AND email = $3)`, [data.username, data.mobileNumber, data.email ?? null]);
        if (dup)
            throw new errors_1.ConflictError('Username, email, or mobile number is already in use');
        const passwordHash = await bcryptjs_1.default.hash(data.password, env_1.env.BCRYPT_SALT_ROUNDS);
        const created = await (0, db_1.queryOne)(`INSERT INTO users (role_id, full_name, username, email, mobile_number, password_hash, language)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, username, full_name AS "fullName", email, mobile_number AS "mobileNumber",
                 language, is_active AS "isActive", created_at AS "createdAt"`, [role.id, data.fullName, data.username, data.email ?? null, data.mobileNumber, passwordHash, data.language]);
        await audit_service_1.auditService.log({
            userId: actorId,
            action: 'CREATE_USER',
            entityType: 'USER',
            entityId: created?.id,
            newValues: { username: data.username, role: data.role },
        });
        return { ...created, role: data.role };
    },
    async listUsers() {
        const res = await (0, db_1.query)(`SELECT u.id, u.username, u.full_name AS "fullName", u.email, u.mobile_number AS "mobileNumber",
              u.language, u.is_active AS "isActive", u.last_login_at AS "lastLoginAt",
              u.created_at AS "createdAt", r.name AS role, r.description AS "roleDescription"
       FROM users u
       JOIN roles r ON r.id = u.role_id
       ORDER BY u.created_at DESC`);
        return res.rows;
    },
    async updateUser(id, data, actorId) {
        const existing = await (0, db_1.queryOne)(`SELECT u.*, r.name AS role_name FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = $1`, [id]);
        if (!existing)
            throw new errors_1.NotFoundError('User not found');
        if (id === actorId && data.isActive === false) {
            throw new errors_1.BadRequestError('You cannot deactivate your own account');
        }
        let roleId = existing.role_id;
        let roleName = existing.role_name;
        if (data.role) {
            const r = await (0, db_1.queryOne)('SELECT id FROM roles WHERE name = $1', [data.role]);
            if (!r)
                throw new errors_1.BadRequestError(`Role ${data.role} not found`);
            roleId = r.id;
            roleName = data.role;
        }
        const updated = await (0, db_1.queryOne)(`UPDATE users
       SET full_name = COALESCE($1, full_name),
           email = CASE WHEN $2::boolean THEN $3 ELSE email END,
           mobile_number = COALESCE($4, mobile_number),
           language = COALESCE($5, language),
           is_active = COALESCE($6, is_active),
           role_id = $7,
           updated_at = NOW()
       WHERE id = $8
       RETURNING id, username, full_name AS "fullName", email, mobile_number AS "mobileNumber",
                 language, is_active AS "isActive"`, [
            data.fullName ?? null,
            data.email !== undefined,
            data.email ?? null,
            data.mobileNumber ?? null,
            data.language ?? null,
            data.isActive ?? null,
            roleId,
            id,
        ]);
        await audit_service_1.auditService.log({
            userId: actorId,
            action: 'UPDATE_USER',
            entityType: 'USER',
            entityId: id,
            oldValues: { role: existing.role_name, isActive: existing.is_active },
            newValues: { role: roleName, isActive: updated?.isActive },
        });
        return { ...updated, role: roleName };
    },
    async changePassword(userId, currentPassword, newPassword) {
        const user = await (0, db_1.queryOne)('SELECT password_hash FROM users WHERE id = $1', [userId]);
        if (!user)
            throw new errors_1.NotFoundError('User not found');
        const matches = await bcryptjs_1.default.compare(currentPassword, user.password_hash);
        if (!matches)
            throw new errors_1.BadRequestError('Current password is incorrect');
        if (currentPassword === newPassword) {
            throw new errors_1.BadRequestError('New password must be different from the current password');
        }
        const passwordHash = await bcryptjs_1.default.hash(newPassword, env_1.env.BCRYPT_SALT_ROUNDS);
        await (0, db_1.query)('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [passwordHash, userId]);
        await audit_service_1.auditService.log({ userId, action: 'CHANGE_PASSWORD', entityType: 'USER', entityId: userId });
    },
    async adminResetPassword(targetUserId, newPassword, actorId) {
        const user = await (0, db_1.queryOne)('SELECT id FROM users WHERE id = $1', [targetUserId]);
        if (!user)
            throw new errors_1.NotFoundError('User not found');
        const passwordHash = await bcryptjs_1.default.hash(newPassword, env_1.env.BCRYPT_SALT_ROUNDS);
        await (0, db_1.query)('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [passwordHash, targetUserId]);
        await audit_service_1.auditService.log({ userId: actorId, action: 'ADMIN_RESET_PASSWORD', entityType: 'USER', entityId: targetUserId });
    },
    async listRoles() {
        const res = await (0, db_1.query)('SELECT id, name, description, permissions FROM roles ORDER BY name ASC');
        return res.rows;
    },
};
//# sourceMappingURL=auth.service.js.map