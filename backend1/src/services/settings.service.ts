import { query, queryOne } from '../config/db';

export const settingsService = {
  async getRaw(key: string): Promise<string | null> {
    const row = await queryOne<{ value: string }>(
      'SELECT value FROM system_settings WHERE key = $1',
      [key],
    );
    return row?.value ?? null;
  },

  async getNumber(key: string, fallback: number): Promise<number> {
    const raw = await this.getRaw(key);
    if (raw === null) return fallback;
    const n = Number(raw);
    return Number.isFinite(n) ? n : fallback;
  },

  async getBoolean(key: string, fallback: boolean): Promise<boolean> {
    const raw = await this.getRaw(key);
    if (raw === null) return fallback;
    return raw.toLowerCase() === 'true' || raw === '1';
  },

  async getString(key: string, fallback: string): Promise<string> {
    const raw = await this.getRaw(key);
    return raw ?? fallback;
  },

  async listAll() {
    const res = await query(
      `SELECT id, key, value, value_type AS "valueType", category, description,
              created_at AS "createdAt", updated_at AS "updatedAt"
       FROM system_settings
       ORDER BY category ASC, key ASC`,
    );
    return res.rows;
  },

  async upsert(key: string, value: string, description?: string, category?: string) {
    const res = await queryOne(
      `INSERT INTO system_settings (key, value, description, category, updated_at)
       VALUES ($1, $2, $3, $4, NOW())
       ON CONFLICT (key) DO UPDATE
         SET value = EXCLUDED.value,
             description = COALESCE(EXCLUDED.description, system_settings.description),
             category = COALESCE(EXCLUDED.category, system_settings.category),
             updated_at = NOW()
       RETURNING id, key, value, value_type AS "valueType", category, description, updated_at AS "updatedAt"`,
      [key, value, description ?? null, category ?? 'GENERAL'],
    );
    return res;
  },
};
