const fs = require('fs');
const path = require('path');
const ws = require('ws');
const { Pool, neonConfig } = require('@neondatabase/serverless');

require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const connStr = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!connStr) {
  console.error('DATABASE_URL or DATABASE_URL_UNPOOLED is required in backend1/.env');
  process.exit(1);
}

neonConfig.webSocketConstructor = ws;
const pool = new Pool({ connectionString: connStr });

async function exportLocalSnapshot() {
  const backupDir = path.resolve(__dirname, '../backups');
  fs.mkdirSync(backupDir, { recursive: true });

  const tablesRes = await pool.query(`
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
    ORDER BY tablename ASC
  `);

  const snapshot = {
    exportedAt: new Date().toISOString(),
    source: 'neon-postgres-production',
    tableCount: tablesRes.rows.length,
    tables: {},
  };

  for (const row of tablesRes.rows) {
    const tableName = row.tablename;
    const dataRes = await pool.query(`SELECT * FROM "public"."${tableName}"`);
    snapshot.tables[tableName] = {
      rowCount: dataRes.rows.length,
      rows: dataRes.rows,
    };
  }

  const latestPath = path.join(backupDir, 'local_db_latest.json');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const archivePath = path.join(backupDir, `snapshot_${stamp}.json`);

  const json = JSON.stringify(snapshot, null, 2);
  fs.writeFileSync(latestPath, json, 'utf8');
  fs.writeFileSync(archivePath, json, 'utf8');

  const nonEmpty = Object.entries(snapshot.tables)
    .filter(([, v]) => v.rowCount > 0)
    .map(([k, v]) => `  - ${k}: ${v.rowCount} rows`);

  console.log(`Saved local DB snapshot (${snapshot.tableCount} tables) to:`);
  console.log(`  ${latestPath}`);
  console.log(`  ${archivePath}`);
  console.log('Tables with data:');
  console.log(nonEmpty.length ? nonEmpty.join('\n') : '  (none)');

  await pool.end();
}

exportLocalSnapshot().catch(async (err) => {
  console.error('Export failed:', err);
  await pool.end();
  process.exit(1);
});
