import { Pool, PoolConfig } from 'pg';
import { Pool as NeonPool, neonConfig } from '@neondatabase/serverless';
import ws from 'ws';

export const isNeonUrl = (connectionString: string) => connectionString.includes('.neon.tech');

/** Neon needs its WebSocket-based pool; every other PostgreSQL server uses plain `pg`. */
export function createPool(connectionString: string, options: PoolConfig = {}): Pool {
  if (!isNeonUrl(connectionString)) {
    return new Pool({ connectionString, ...options });
  }
  neonConfig.webSocketConstructor = ws;
  return new NeonPool({ connectionString, ...options }) as unknown as Pool;
}
