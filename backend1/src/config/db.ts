import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { Pool as NeonPool, neonConfig } from '@neondatabase/serverless';
import ws from 'ws';
import { env } from './env';
import { logger } from './logger';

const isNeonHost = env.DATABASE_URL.includes('.neon.tech');

if (isNeonHost) {
  neonConfig.webSocketConstructor = ws;
}

export const pool: Pool = isNeonHost
  ? (new NeonPool({
      connectionString: env.DATABASE_URL,
      max: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    }) as unknown as Pool)
  : new Pool({
      connectionString: env.DATABASE_URL,
      max: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    });

pool.on('error', (err) => {
  logger.error('Unexpected PostgreSQL pool error', { error: err.message });
});

export type DbClient = Pool | PoolClient;

export async function query<T extends QueryResultRow = any>(
  text: string,
  params?: unknown[],
  client?: DbClient,
): Promise<QueryResult<T>> {
  const executor = client ?? pool;
  return executor.query<T>(text, params);
}

export async function queryOne<T extends QueryResultRow = any>(
  text: string,
  params?: unknown[],
  client?: DbClient,
): Promise<T | null> {
  const res = await query<T>(text, params, client);
  return res.rows[0] ?? null;
}

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function checkDatabaseConnection(): Promise<boolean> {
  try {
    await pool.query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}

export async function closePool(): Promise<void> {
  await pool.end();
}
