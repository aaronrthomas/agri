import 'dotenv/config';
import pg from 'pg';
import { Pool as NeonPool, neonConfig } from '@neondatabase/serverless';
import ws from 'ws';

const connStr = process.env.DATABASE_URL || '';
const isNeonHost = connStr.includes('.neon.tech');

if (isNeonHost) {
  neonConfig.webSocketConstructor = ws;
}

export const pool = isNeonHost
  ? new NeonPool({
      connectionString: connStr,
      max: 10,
    })
  : new pg.Pool({
      connectionString: connStr,
      ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : false,
      max: 10,
    });
export const query = (sql, values = []) => pool.query(sql, values);
export async function transaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
