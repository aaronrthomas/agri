"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.settingsService = void 0;
const db_1 = require("../config/db");
exports.settingsService = {
    async getRaw(key) {
        const row = await (0, db_1.queryOne)('SELECT value FROM system_settings WHERE key = $1', [key]);
        return row?.value ?? null;
    },
    async getNumber(key, fallback) {
        const raw = await this.getRaw(key);
        if (raw === null)
            return fallback;
        const n = Number(raw);
        return Number.isFinite(n) ? n : fallback;
    },
    async getBoolean(key, fallback) {
        const raw = await this.getRaw(key);
        if (raw === null)
            return fallback;
        return raw.toLowerCase() === 'true' || raw === '1';
    },
    async getString(key, fallback) {
        const raw = await this.getRaw(key);
        return raw ?? fallback;
    },
    async listAll() {
        const res = await (0, db_1.query)(`SELECT id, key, value, value_type AS "valueType", category, description,
              created_at AS "createdAt", updated_at AS "updatedAt"
       FROM system_settings
       ORDER BY category ASC, key ASC`);
        return res.rows;
    },
    async upsert(key, value, description, category) {
        const res = await (0, db_1.queryOne)(`INSERT INTO system_settings (key, value, description, category, updated_at)
       VALUES ($1, $2, $3, $4, NOW())
       ON CONFLICT (key) DO UPDATE
         SET value = EXCLUDED.value,
             description = COALESCE(EXCLUDED.description, system_settings.description),
             category = COALESCE(EXCLUDED.category, system_settings.category),
             updated_at = NOW()
       RETURNING id, key, value, value_type AS "valueType", category, description, updated_at AS "updatedAt"`, [key, value, description ?? null, category ?? 'GENERAL']);
        return res;
    },
};
//# sourceMappingURL=settings.service.js.map