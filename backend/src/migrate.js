import 'dotenv/config';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { pool } from './db.js';
const dir=fileURLToPath(new URL('../sql/',import.meta.url));
async function run(){
 const client=await pool.connect();
 try{
  await client.query('SELECT pg_advisory_lock(837552)');
  await client.query('CREATE TABLE IF NOT EXISTS schema_migrations(filename text primary key,applied_at timestamptz not null default now())');
  for(const name of (await readdir(dir)).filter(n=>/^\d+.*\.sql$/.test(n)).sort()){
   if((await client.query('SELECT 1 FROM schema_migrations WHERE filename=$1',[name])).rowCount) continue;
   await client.query('BEGIN');
   try{await client.query(await readFile(path.join(dir,name),'utf8'));await client.query('INSERT INTO schema_migrations(filename) VALUES($1)',[name]);await client.query('COMMIT');console.log('Applied',name);}
   catch(e){await client.query('ROLLBACK');throw e;}
  }
  console.log('Migrations complete');
 }finally{await client.query('SELECT pg_advisory_unlock(837552)');client.release();await pool.end();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
