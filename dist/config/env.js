"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.env = void 0;
const dotenv_1 = __importDefault(require("dotenv"));
const zod_1 = require("zod");
dotenv_1.default.config();
const envSchema = zod_1.z.object({
    NODE_ENV: zod_1.z.enum(['development', 'test', 'production']).default('development'),
    PORT: zod_1.z.coerce.number().int().positive().default(4000),
    HOST: zod_1.z.string().default('0.0.0.0'),
    APP_NAME: zod_1.z.string().default('Agri Equipment Rental Management System'),
    DATABASE_URL: zod_1.z
        .string()
        .min(1, 'DATABASE_URL is required')
        .default('postgresql://agri_admin:change_me@localhost:5432/agri_rental_db?schema=public'),
    JWT_ACCESS_SECRET: zod_1.z
        .string()
        .min(16, 'JWT_ACCESS_SECRET must be at least 16 characters')
        .default('dev-only-insecure-secret-change-in-production-please'),
    JWT_ACCESS_EXPIRES_IN: zod_1.z.string().default('8h'),
    JWT_ISSUER: zod_1.z.string().default('agri-rental-api'),
    BCRYPT_SALT_ROUNDS: zod_1.z.coerce.number().int().min(8).max(15).default(12),
    CORS_ORIGINS: zod_1.z.string().default('http://localhost:3000,http://localhost:5173'),
    RATE_LIMIT_WINDOW_MS: zod_1.z.coerce.number().int().positive().default(15 * 60 * 1000),
    RATE_LIMIT_MAX_REQUESTS: zod_1.z.coerce.number().int().positive().default(300),
    AUTH_RATE_LIMIT_MAX: zod_1.z.coerce.number().int().positive().default(20),
    UPLOAD_DIR: zod_1.z.string().default('./uploads'),
    MAX_FILE_SIZE_MB: zod_1.z.coerce.number().positive().default(5),
    BACKUP_DIR: zod_1.z.string().default('./backups'),
    ENABLE_CRON_JOBS: zod_1.z
        .string()
        .transform((v) => v === 'true')
        .default('false'),
    ALERT_SCAN_CRON: zod_1.z.string().default('0 */6 * * *'),
    SMS_PROVIDER: zod_1.z.enum(['noop', 'custom']).default('noop'),
    WHATSAPP_PROVIDER: zod_1.z.enum(['noop', 'custom']).default('noop'),
});
const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
    console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
    throw new Error('Invalid environment configuration');
}
exports.env = {
    ...parsed.data,
    corsOriginList: parsed.data.CORS_ORIGINS.split(',')
        .map((o) => o.trim())
        .filter(Boolean),
};
//# sourceMappingURL=env.js.map