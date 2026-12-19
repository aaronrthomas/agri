import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { query, pool } from './db.js';
const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
if (!ADMIN_NAME || !ADMIN_EMAIL || !ADMIN_PASSWORD || ADMIN_PASSWORD.length < 12) {
  console.error('Set ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD (at least 12 characters) in .env');
  process.exit(1);
}
try {
  const hash = await bcrypt.hash(ADMIN_PASSWORD, 12);
  const result = await query("INSERT INTO users(name,email,password_hash,role) VALUES($1,lower($2),$3,'owner') ON CONFLICT (email) DO NOTHING RETURNING id", [ADMIN_NAME, ADMIN_EMAIL, hash]);
  console.log(result.rowCount ? 'Owner account created' : 'Account already exists; no changes made');
} catch (err) { console.error(err); process.exitCode = 1; }
finally { await pool.end(); }
