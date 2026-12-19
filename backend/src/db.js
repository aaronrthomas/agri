import 'dotenv/config';
import pg from 'pg';
export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: true } : undefined,
  max: 10,
  connectionTimeoutMillis: 5000
});
export const query = (sql, values=[]) => pool.query(sql, values);
export async function tx(fn) {
  const client = await pool.connect();
  try { await client.query('BEGIN'); const result = await fn(client); await client.query('COMMIT'); return result; }
  catch (e) { await client.query('ROLLBACK'); throw e; }
  finally { client.release(); }
}
export function fail(status, message) { const e = new Error(message); e.status=status; throw e; }
export function first(result, label='Record') { if(!result.rowCount) fail(404, label+' not found'); return result.rows[0]; }
export function paise(rupees) { const v=Number(rupees); if(!Number.isFinite(v)||v<0) fail(400,'Invalid amount'); return Math.round(v*100); }
