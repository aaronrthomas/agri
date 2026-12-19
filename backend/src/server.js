import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { pool } from './db.js';
import { router } from './routes.js';

if (!process.env.DATABASE_URL || !process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)
  throw new Error('Set DATABASE_URL and JWT_SECRET (at least 32 characters)');
const app = express();
app.disable('x-powered-by');
app.use(helmet());
app.use(cors({ origin: (process.env.FRONTEND_ORIGIN || 'http://localhost:3000').split(',').map(s => s.trim()) }));
app.use(express.json({ limit: '1mb' }));
app.use('/api/auth', rateLimit({ windowMs: 15*60*1000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false }));
app.get('/health', async (_req, res, next) => {
  try { await pool.query('SELECT 1'); res.json({ status: 'ok' }); }
  catch (err) { next(err); }
});
app.use('/api', router);
app.use((_req, res) => res.status(404).json({ error: 'Route not found' }));
app.use((err, _req, res, _next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Malformed JSON' });
  if (err.code === '23505' || err.code === '23P01') return res.status(409).json({ error: 'Duplicate record or conflicting booking' });
  if (['23503','23514','22P02','22003'].includes(err.code)) return res.status(400).json({ error: 'Invalid input or referenced record' });
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});
const server = app.listen(Number(process.env.PORT || 4000), () => console.log('AgriTech API started'));
const shutdown = () => server.close(() => pool.end());
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
