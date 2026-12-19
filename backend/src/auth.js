import jwt from 'jsonwebtoken';
import { query } from './db.js';

export async function authenticate(req, res, next) {
  const token = /^Bearer (.+)$/i.exec(req.headers.authorization || '')?.[1];
  if (!token) return res.status(401).json({ error: 'Bearer token required' });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    const result = await query(
      'SELECT u.id, u.role, u.name, u.email, o.id AS operator_id FROM users u LEFT JOIN operators o ON o.user_id = u.id WHERE u.id = $1 AND u.active = true',
      [payload.sub]
    );
    if (!result.rowCount) return res.status(401).json({ error: 'Invalid user' });
    req.user = result.rows[0];
    next();
  } catch (err) {
    if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }
    next(err);
  }
}

export const allow = (...roles) => (req, res, next) =>
  roles.includes(req.user?.role) ? next() : res.status(403).json({ error: 'Insufficient permissions' });
