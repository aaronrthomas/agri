"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.adminResetPasswordSchema = exports.changePasswordSchema = exports.updateUserSchema = exports.createUserSchema = exports.loginSchema = void 0;
const zod_1 = require("zod");
const enums_1 = require("../types/enums");
exports.loginSchema = zod_1.z.object({
    username: zod_1.z.string().min(1, 'Username or mobile number is required'),
    password: zod_1.z.string().min(1, 'Password is required'),
});
exports.createUserSchema = zod_1.z.object({
    fullName: zod_1.z.string().min(2).max(150),
    username: zod_1.z.string().min(3).max(80).regex(/^[a-zA-Z0-9_.-]+$/),
    email: zod_1.z.string().email().optional().nullable(),
    mobileNumber: zod_1.z.string().min(10).max(15),
    password: zod_1.z.string().min(8, 'Password must be at least 8 characters'),
    role: zod_1.z.nativeEnum(enums_1.RoleName),
    language: zod_1.z.nativeEnum(enums_1.Language).default(enums_1.Language.HI),
});
exports.updateUserSchema = zod_1.z.object({
    fullName: zod_1.z.string().min(2).max(150).optional(),
    email: zod_1.z.string().email().optional().nullable(),
    mobileNumber: zod_1.z.string().min(10).max(15).optional(),
    role: zod_1.z.nativeEnum(enums_1.RoleName).optional(),
    language: zod_1.z.nativeEnum(enums_1.Language).optional(),
    isActive: zod_1.z.boolean().optional(),
});
exports.changePasswordSchema = zod_1.z.object({
    currentPassword: zod_1.z.string().min(1),
    newPassword: zod_1.z.string().min(8, 'New password must be at least 8 characters'),
});
exports.adminResetPasswordSchema = zod_1.z.object({
    newPassword: zod_1.z.string().min(8, 'New password must be at least 8 characters'),
});
//# sourceMappingURL=auth.validator.js.map