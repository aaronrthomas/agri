import 'dotenv/config';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { pool } from './db.js';

const dir = fileURLToPath(new URL('../sql/', import.meta.url));
const client = await pool.connect();
try {
  await client.query('SELECT pg_advisory_lock(582914)');
  await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (filename TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())');
  const files = (await readdir(dir)).filter(f => /^\d+_.*\.sql$/.test(f)).sort();
  for (const name of files) {
    const exists = await client.query('SELECT 1 FROM schema_migrations WHERE filename=$1', [name]);
    if (exists.rowCount) continue;
    await client.query('BEGIN');
    try {
      await client.query(await readFile(path.join(dir, name), 'utf8'));
      await client.query('INSERT INTO schema_migrations(filename) VALUES ($1)', [name]);
      await client.query('COMMIT');
      console.log('Applied ' + name);
    } catch (err) { await client.query('ROLLBACK'); throw err; }
  }
  console.log('Migrations complete');
} catch (err) { console.error(err); process.exitCode = 1; }
finally {
  try { await client.query('SELECT pg_advisory_unlock(582914)'); }
  finally { client.release(); await pool.end(); }
}
