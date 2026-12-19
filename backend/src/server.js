import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { pool } from './db.js';
import { router } from './routes.js';

if (!process.env.DATABASE_URL || !process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error('Set DATABASE_URL and JWT_SECRET (at least 32 characters)');
}

export const app = express();
app.disable('x-powered-by');
if (process.env.TRUST_PROXY === 'true') {
  app.set('trust proxy', 1);
}

app.use(helmet());
app.use(
  cors({
    origin: (process.env.FRONTEND_ORIGIN || 'http://localhost:3000')
      .split(',')
      .map((s) => s.trim()),
    exposedHeaders: ['X-Total-Count'],
  })
);
app.use(express.json({ limit: '1mb' }));

// Rate-limit login strictly without blocking authenticated /api/auth/me checks
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.LOGIN_RATE_LIMIT || 30),
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please try again later.' },
});
app.use('/api/auth/login', loginLimiter);

app.get('/health', async (_req, res, next) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  } catch (err) {
    next(err);
  }
});

app.use('/api', router);
app.use((_req, res) => res.status(404).json({ error: 'Route not found' }));
app.use((err, _req, res, _next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Malformed JSON' });
  }
  if (err.code === '23P01') {
    if (err.constraint === 'no_operator_overlap') {
      return res.status(409).json({ error: 'Operator is already assigned to another booking during this time period' });
    }
    return res.status(409).json({ error: 'Equipment is already booked for this time period' });
  }
  if (err.code === '23505') {
    if (err.constraint === 'invoices_booking_id_key') {
      return res.status(409).json({ error: 'An invoice already exists for this booking' });
    }
    if (err.constraint === 'one_active_tool_rental') {
      return res.status(409).json({ error: 'Tool is already checked out' });
    }
    if (err.constraint === 'jobs_booking_id_key') {
      return res.status(409).json({ error: 'Job is already completed for this booking' });
    }
    return res.status(409).json({ error: 'Duplicate record or conflicting booking' });
  }
  if (['23503', '23514', '22P02', '22003'].includes(err.code)) {
    return res.status(400).json({ error: 'Invalid input or referenced record' });
  }
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

const port = Number(process.env.PORT || 4000);
const server = app.listen(port, () => console.log(`AgriTech API started on port ${port}`));
const shutdown = () => server.close(() => pool.end());
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
