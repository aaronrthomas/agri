import { Router } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { query, transaction } from './db.js';
import { authenticate, allow } from './auth.js';
import { calculateAmountPaise } from './pricing.js';

export const router = Router();

const id = z.coerce.number().int().positive();
const money = z.number().int().safe().nonnegative();
const timestamp = z.string().datetime({ offset: true });
const note = z.string().trim().max(2000).nullable().optional();
const name = z.string().trim().min(1).max(200);
const optionalPositive = z.preprocess((v) => (v === '' || v === null || v === undefined ? undefined : Number(v)), z.number().positive().optional());
const optionalNonNeg = z.preprocess((v) => (v === '' || v === null || v === undefined ? undefined : Number(v)), z.number().nonnegative().optional());

const office = allow('owner', 'manager', 'staff');
const managers = allow('owner', 'manager');
const owners = allow('owner');
const allRoles = allow('owner', 'manager', 'staff', 'operator');

const fail = (status, message) => {
  const e = new Error(message);
  e.status = status;
  throw e;
};

const parseOffset = (v) => {
  const n = Number(v || 0);
  return Number.isSafeInteger(n) && n >= 0 && n <= 1000000 ? n : 0;
};

const parseLimit = (v, fallback = 100) => {
  const n = Number(v || fallback);
  return Number.isSafeInteger(n) && n > 0 && n <= 500 ? n : fallback;
};

const get = async (c, sql, args) => {
  const r = await c.query(sql, args);
  if (!r.rowCount) fail(404, 'Record not found');
  return r.rows[0];
};

const handle = (schema, fn) => async (req, res, next) => {
  try {
    const data = schema ? schema.parse(req.body) : undefined;
    const result = await fn(req, data, res);
    res.status(req.method === 'POST' ? 201 : 200).json(result);
  } catch (e) {
    if (e instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: e.flatten() });
    }
    if (e.status) return res.status(e.status).json({ error: e.message });
    next(e);
  }
};

// ---------------------------------------------------------------------------
// Authentication
// ---------------------------------------------------------------------------
router.post(
  '/auth/login',
  handle(
    z.object({ email: z.string().email(), password: z.string().min(1) }),
    async (_req, b) => {
      const r = await query(
        'SELECT u.id, u.name, u.email, u.role, u.password_hash, o.id AS operator_id FROM users u LEFT JOIN operators o ON o.user_id = u.id WHERE u.email = lower($1) AND u.active = true',
        [b.email]
      );
      if (!r.rowCount || !(await bcrypt.compare(b.password, r.rows[0].password_hash))) {
        fail(401, 'Invalid credentials');
      }
      const u = r.rows[0];
      return {
        token: jwt.sign({}, process.env.JWT_SECRET, {
          subject: String(u.id),
          expiresIn: '8h',
          algorithm: 'HS256',
        }),
        token_type: 'Bearer',
        expires_in: 28800,
        user: {
          id: u.id,
          name: u.name,
          email: u.email,
          role: u.role,
          operator_id: u.operator_id ?? null,
        },
      };
    }
  )
);

router.use(authenticate);

router.get('/auth/me', handle(null, (req) => req.user));
router.post('/auth/logout', handle(null, () => ({ ok: true })));

// ---------------------------------------------------------------------------
// User administration (owner only)
// ---------------------------------------------------------------------------
router.get(
  '/users',
  owners,
  handle(null, async () => {
    const r = await query(
      'SELECT u.id, u.name, u.email, u.role, u.active, u.created_at, o.id AS operator_id, o.name AS operator_name FROM users u LEFT JOIN operators o ON o.user_id = u.id ORDER BY u.id'
    );
    return r.rows;
  })
);

router.post(
  '/users',
  owners,
  handle(
    z.object({
      name,
      email: z.string().email(),
      password: z.string().min(8).max(128),
      role: z.enum(['owner', 'manager', 'staff', 'operator']),
      operator_id: id.nullable().optional(),
    }),
    async (_req, b) =>
      transaction(async (c) => {
        const hash = await bcrypt.hash(b.password, 12);
        const user = (
          await c.query(
            'INSERT INTO users(name, email, password_hash, role) VALUES($1, lower($2), $3, $4) RETURNING id, name, email, role, active, created_at',
            [b.name, b.email, hash, b.role]
          )
        ).rows[0];
        if (b.operator_id) {
          await get(c, 'SELECT id FROM operators WHERE id = $1 FOR UPDATE', [b.operator_id]);
          await c.query('UPDATE operators SET user_id = $2 WHERE id = $1', [b.operator_id, user.id]);
        }
        return { ...user, operator_id: b.operator_id ?? null };
      })
  )
);

router.patch(
  '/users/:id',
  owners,
  handle(
    z
      .object({
        name,
        role: z.enum(['owner', 'manager', 'staff', 'operator']),
        active: z.boolean(),
        password: z.string().min(8).max(128),
      })
      .partial()
      .strict(),
    async (req, b) => {
      const targetId = id.parse(req.params.id);
      if (String(targetId) === String(req.user.id)) {
        if (b.active === false) fail(409, 'You cannot deactivate your own account');
        if (b.role && b.role !== 'owner') fail(409, 'You cannot change your own owner role');
      }
      const updates = [];
      const args = [targetId];
      if (b.name !== undefined) {
        args.push(b.name);
        updates.push(`name = $${args.length}`);
      }
      if (b.role !== undefined) {
        args.push(b.role);
        updates.push(`role = $${args.length}`);
      }
      if (b.active !== undefined) {
        args.push(b.active);
        updates.push(`active = $${args.length}`);
      }
      if (b.password !== undefined) {
        args.push(await bcrypt.hash(b.password, 12));
        updates.push(`password_hash = $${args.length}`);
      }
      if (!updates.length) fail(400, 'No changes supplied');
      return get(
        { query },
        `UPDATE users SET ${updates.join(', ')} WHERE id = $1 RETURNING id, name, email, role, active, created_at`,
        args
      );
    }
  )
);

// ---------------------------------------------------------------------------
// Farmers
// ---------------------------------------------------------------------------
router.get(
  '/farmers',
  office,
  handle(null, async (req, _data, res) => {
    const search = req.query.search ? `%${String(req.query.search).trim()}%` : null;
    const village = req.query.village ? String(req.query.village).trim() : null;
    const lim = parseLimit(req.query.limit, 100);
    const off = parseOffset(req.query.offset);

    const where = [];
    const args = [];
    if (search) {
      args.push(search);
      where.push(`(f.name ILIKE $${args.length} OR f.phone ILIKE $${args.length} OR f.village ILIKE $${args.length} OR COALESCE(f.district, '') ILIKE $${args.length})`);
    }
    if (village) {
      args.push(village);
      where.push(`LOWER(f.village) = LOWER($${args.length})`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const countRes = await query(`SELECT COUNT(*)::int AS total FROM farmers f ${whereSql}`, args);
    res.setHeader('X-Total-Count', String(countRes.rows[0].total));

    args.push(lim, off);
    const r = await query(
      `SELECT
         f.*,
         COALESCE(fld.field_count, 0)::int AS field_count,
         COALESCE(bk.booking_count, 0)::int AS booking_count,
         COALESCE(inv.billed_paise, 0)::bigint AS total_billed_paise,
         COALESCE(inv.paid_paise, 0)::bigint AS total_paid_paise,
         COALESCE(inv.outstanding_paise, 0)::bigint AS outstanding_paise
       FROM farmers f
       LEFT JOIN (
         SELECT farmer_id, COUNT(*)::int AS field_count FROM fields GROUP BY farmer_id
       ) fld ON fld.farmer_id = f.id
       LEFT JOIN (
         SELECT farmer_id, COUNT(*)::int AS booking_count FROM bookings GROUP BY farmer_id
       ) bk ON bk.farmer_id = f.id
       LEFT JOIN (
         SELECT
           b.farmer_id,
           SUM(ib.total_paise)::bigint AS billed_paise,
           SUM(ib.paid_paise)::bigint AS paid_paise,
           SUM(ib.outstanding_paise)::bigint AS outstanding_paise
         FROM invoice_balances ib
         JOIN bookings b ON b.id = ib.booking_id
         GROUP BY b.farmer_id
       ) inv ON inv.farmer_id = f.id
       ${whereSql}
       ORDER BY f.id DESC
       LIMIT $${args.length - 1} OFFSET $${args.length}`,
      args
    );
    return r.rows;
  })
);

router.get(
  '/farmers/:id',
  office,
  handle(null, async (req) => {
    const fid = id.parse(req.params.id);
    const farmer = await get({ query }, 'SELECT * FROM farmers WHERE id = $1', [fid]);
    const [fields, bookings, invoices, toolRentals] = await Promise.all([
      query('SELECT * FROM fields WHERE farmer_id = $1 ORDER BY id DESC', [fid]),
      query(
        `SELECT b.*, e.name AS equipment_name, e.category AS equipment_category, o.name AS operator_name, f.name AS field_name
         FROM bookings b
         JOIN equipment e ON e.id = b.equipment_id
         LEFT JOIN operators o ON o.id = b.operator_id
         LEFT JOIN fields f ON f.id = b.field_id
         WHERE b.farmer_id = $1
         ORDER BY b.start_at DESC`,
        [fid]
      ),
      query(
        `SELECT ib.*, i.quantity_thousandths, i.rate_paise, i.discount_paise, i.created_at,
                b.agreed_billing_unit, e.name AS equipment_name,
                CASE
                  WHEN ib.outstanding_paise = 0 THEN 'paid'
                  WHEN ib.paid_paise > 0 THEN 'partial'
                  ELSE 'unpaid'
                END AS payment_status
         FROM invoice_balances ib
         JOIN invoices i ON i.id = ib.id
         JOIN bookings b ON b.id = ib.booking_id
         JOIN equipment e ON e.id = b.equipment_id
         WHERE b.farmer_id = $1
         ORDER BY ib.id DESC`,
        [fid]
      ),
      query(
        `SELECT tr.*, t.name AS tool_name
         FROM tool_rentals tr
         JOIN tools t ON t.id = tr.tool_id
         WHERE tr.farmer_id = $1
         ORDER BY tr.checkout_at DESC`,
        [fid]
      ),
    ]);

    let totalBilled = 0n;
    let totalPaid = 0n;
    let totalOutstanding = 0n;
    for (const inv of invoices.rows) {
      totalBilled += BigInt(inv.total_paise);
      totalPaid += BigInt(inv.paid_paise);
      totalOutstanding += BigInt(inv.outstanding_paise);
    }

    return {
      ...farmer,
      summary: {
        field_count: fields.rowCount,
        booking_count: bookings.rowCount,
        total_billed_paise: totalBilled.toString(),
        total_paid_paise: totalPaid.toString(),
        outstanding_paise: totalOutstanding.toString(),
      },
      fields: fields.rows,
      bookings: bookings.rows,
      invoices: invoices.rows,
      tool_rentals: toolRentals.rows,
    };
  })
);

router.post(
  '/farmers',
  office,
  handle(
    z.object({
      name,
      phone: z.string().trim().min(5).max(20),
      village: name,
      district: note,
      notes: note,
    }),
    async (_req, b) =>
      (
        await query(
          'INSERT INTO farmers(name, phone, village, district, notes) VALUES($1, $2, $3, $4, $5) RETURNING *',
          [b.name, b.phone, b.village, b.district ?? null, b.notes ?? null]
        )
      ).rows[0]
  )
);

// ---------------------------------------------------------------------------
// Fields
// ---------------------------------------------------------------------------
router.post(
  '/fields',
  office,
  handle(
    z.object({
      farmer_id: id,
      name: note,
      village: name,
      crop: note,
      area_acres: z.number().positive(),
    }),
    async (_req, b) =>
      (
        await query(
          'INSERT INTO fields(farmer_id, name, village, crop, area_acres) VALUES($1, $2, $3, $4, $5) RETURNING *',
          [b.farmer_id, b.name ?? null, b.village, b.crop ?? null, b.area_acres]
        )
      ).rows[0]
  )
);

router.get(
  '/fields',
  office,
  handle(null, async (req) => {
    const where = [];
    const args = [];
    if (req.query.farmer_id) {
      args.push(id.parse(req.query.farmer_id));
      where.push(`fl.farmer_id = $${args.length}`);
    }
    if (req.query.village) {
      args.push(String(req.query.village).trim());
      where.push(`LOWER(fl.village) = LOWER($${args.length})`);
    }
    if (req.query.crop) {
      args.push(`%${String(req.query.crop).trim()}%`);
      where.push(`COALESCE(fl.crop, '') ILIKE $${args.length}`);
    }
    if (req.query.search) {
      args.push(`%${String(req.query.search).trim()}%`);
      where.push(`(COALESCE(fl.name, '') ILIKE $${args.length} OR fl.village ILIKE $${args.length} OR COALESCE(fl.crop, '') ILIKE $${args.length} OR fm.name ILIKE $${args.length})`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const r = await query(
      `SELECT fl.*, fm.name AS farmer_name, fm.phone AS farmer_phone
       FROM fields fl
       JOIN farmers fm ON fm.id = fl.farmer_id
       ${whereSql}
       ORDER BY fl.id DESC
       LIMIT 200`,
      args
    );
    return r.rows;
  })
);

// ---------------------------------------------------------------------------
// Equipment
// ---------------------------------------------------------------------------
router.get(
  '/equipment',
  allRoles,
  handle(null, async (req) => {
    const where = [];
    const args = [];
    if (req.query.category) {
      args.push(String(req.query.category).trim());
      where.push(`LOWER(e.category) = LOWER($${args.length})`);
    }
    if (req.query.search) {
      args.push(`%${String(req.query.search).trim()}%`);
      where.push(`(e.name ILIKE $${args.length} OR e.category ILIKE $${args.length} OR COALESCE(e.registration_number, '') ILIKE $${args.length})`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const statusFilter = req.query.status ? String(req.query.status).trim().toLowerCase() : null;

    const r = await query(
      `SELECT
         e.*,
         active_bk.id AS active_booking_id,
         active_bk.farmer_name AS current_farmer_name,
         CASE
           WHEN e.status = 'available' AND active_bk.id IS NOT NULL THEN 'rented'
           ELSE e.status
         END AS effective_status,
         (e.service_due_hours IS NOT NULL AND e.engine_hours >= e.service_due_hours) AS service_overdue,
         COALESCE(job_stats.completed_jobs, 0)::int AS completed_jobs,
         COALESCE(fuel_stats.total_fuel_cost_paise, 0)::bigint AS total_fuel_cost_paise,
         COALESCE(fuel_stats.total_fuel_litres, 0)::numeric(12,3) AS total_fuel_litres
       FROM equipment e
       LEFT JOIN LATERAL (
         SELECT b.id, f.name AS farmer_name
         FROM bookings b
         JOIN farmers f ON f.id = b.farmer_id
         WHERE b.equipment_id = e.id AND b.status = 'in_progress'
         ORDER BY b.start_at ASC
         LIMIT 1
       ) active_bk ON true
       LEFT JOIN (
         SELECT b.equipment_id, COUNT(*)::int AS completed_jobs
         FROM jobs j
         JOIN bookings b ON b.id = j.booking_id
         GROUP BY b.equipment_id
       ) job_stats ON job_stats.equipment_id = e.id
       LEFT JOIN (
         SELECT equipment_id, SUM(cost_paise)::bigint AS total_fuel_cost_paise, SUM(litres)::numeric(12,3) AS total_fuel_litres
         FROM fuel_logs
         GROUP BY equipment_id
       ) fuel_stats ON fuel_stats.equipment_id = e.id
       ${whereSql}
       ORDER BY e.id`,
      args
    );

    if (statusFilter) {
      return r.rows.filter((row) => row.effective_status === statusFilter || row.status === statusFilter);
    }
    return r.rows;
  })
);

router.post(
  '/equipment',
  managers,
  handle(
    z.object({
      name,
      category: name,
      registration_number: note,
      billing_unit: z.enum(['hour', 'acre', 'day']),
      rate_paise: money,
      service_due_hours: optionalNonNeg,
      engine_hours: optionalNonNeg,
    }),
    async (_req, b) =>
      (
        await query(
          'INSERT INTO equipment(name, category, registration_number, billing_unit, rate_paise, service_due_hours, engine_hours) VALUES($1, $2, $3, $4, $5, $6, $7) RETURNING *',
          [
            b.name,
            b.category,
            b.registration_number ?? null,
            b.billing_unit,
            b.rate_paise,
            b.service_due_hours ?? null,
            b.engine_hours ?? 0,
          ]
        )
      ).rows[0]
  )
);

router.get(
  '/equipment/availability',
  allRoles,
  handle(null, async (req) => {
    const eid = id.parse(req.query.equipment_id);
    const start = timestamp.parse(req.query.start_at);
    const end = timestamp.parse(req.query.end_at);
    if (new Date(end) <= new Date(start)) fail(400, 'Invalid time range');
    const r = await query(
      `SELECT e.id, e.name, e.status,
              (e.status = 'available' AND NOT EXISTS(
                SELECT 1 FROM bookings b
                WHERE b.equipment_id = e.id
                  AND b.status IN ('confirmed', 'in_progress')
                  AND b.period && tstzrange($2::timestamptz, $3::timestamptz, '[)')
              )) AS available
       FROM equipment e
       WHERE e.id = $1`,
      [eid, start, end]
    );
    return r.rows[0] || fail(404, 'Equipment not found');
  })
);

// ---------------------------------------------------------------------------
// Operators
// ---------------------------------------------------------------------------
router.get(
  '/operators/me',
  allRoles,
  handle(null, async (req) => {
    if (!req.user.operator_id) return null;
    const r = await query('SELECT * FROM operators WHERE id = $1', [req.user.operator_id]);
    return r.rows[0] || null;
  })
);

router.get(
  '/operators/availability',
  office,
  handle(null, async (req) => {
    const oid = id.parse(req.query.operator_id);
    const start = timestamp.parse(req.query.start_at);
    const end = timestamp.parse(req.query.end_at);
    if (new Date(end) <= new Date(start)) fail(400, 'Invalid time range');
    const r = await query(
      `SELECT o.id, o.name, o.active,
              (o.active = true AND NOT EXISTS(
                SELECT 1 FROM bookings b
                WHERE b.operator_id = o.id
                  AND b.status IN ('confirmed', 'in_progress')
                  AND b.period && tstzrange($2::timestamptz, $3::timestamptz, '[)')
              )) AS available
       FROM operators o
       WHERE o.id = $1`,
      [oid, start, end]
    );
    return r.rows[0] || fail(404, 'Operator not found');
  })
);

router.get(
  '/operators',
  office,
  handle(null, async (req) => {
    const args = [];
    let whereSql = '';
    if (req.query.active === 'true' || req.query.active === 'false') {
      args.push(req.query.active === 'true');
      whereSql = 'WHERE o.active = $1';
    }
    const r = await query(
      `SELECT
         o.*,
         u.email AS linked_user_email,
         COALESCE(act.active_bookings_count, 0)::int AS active_bookings_count,
         COALESCE(done.completed_jobs_count, 0)::int AS completed_jobs_count
       FROM operators o
       LEFT JOIN users u ON u.id = o.user_id
       LEFT JOIN (
         SELECT operator_id, COUNT(*)::int AS active_bookings_count
         FROM bookings
         WHERE status IN ('confirmed', 'in_progress') AND operator_id IS NOT NULL
         GROUP BY operator_id
       ) act ON act.operator_id = o.id
       LEFT JOIN (
         SELECT b.operator_id, COUNT(*)::int AS completed_jobs_count
         FROM jobs j
         JOIN bookings b ON b.id = j.booking_id
         WHERE b.operator_id IS NOT NULL
         GROUP BY b.operator_id
       ) done ON done.operator_id = o.id
       ${whereSql}
       ORDER BY o.id`,
      args
    );
    return r.rows;
  })
);

router.post(
  '/operators',
  managers,
  handle(
    z.object({ name, phone: note, active: z.boolean().optional() }),
    async (_req, b) =>
      (
        await query('INSERT INTO operators(name, phone, active) VALUES($1, $2, $3) RETURNING *', [
          b.name,
          b.phone ?? null,
          b.active ?? true,
        ])
      ).rows[0]
  )
);

// ---------------------------------------------------------------------------
// Bookings & Schedules
// ---------------------------------------------------------------------------
router.get(
  '/bookings',
  allRoles,
  handle(null, async (req, _data, res) => {
    const where = [];
    const args = [];

    // Scope operators strictly to their own assigned bookings
    if (req.user.role === 'operator') {
      if (!req.user.operator_id) {
        res.setHeader('X-Total-Count', '0');
        return [];
      }
      args.push(req.user.operator_id);
      where.push(`b.operator_id = $${args.length}`);
    } else if (req.query.operator_id) {
      args.push(id.parse(req.query.operator_id));
      where.push(`b.operator_id = $${args.length}`);
    }

    if (req.query.status) {
      const statuses = String(req.query.status)
        .split(',')
        .map((s) => s.trim())
        .filter((s) => ['requested', 'confirmed', 'in_progress', 'completed', 'cancelled'].includes(s));
      if (statuses.length) {
        args.push(statuses);
        where.push(`b.status = ANY($${args.length}::text[])`);
      }
    }
    if (req.query.farmer_id) {
      args.push(id.parse(req.query.farmer_id));
      where.push(`b.farmer_id = $${args.length}`);
    }
    if (req.query.equipment_id) {
      args.push(id.parse(req.query.equipment_id));
      where.push(`b.equipment_id = $${args.length}`);
    }
    if (req.query.needs_rescheduling === 'true') {
      where.push('b.needs_rescheduling = true');
    }
    if (req.query.from) {
      args.push(timestamp.parse(req.query.from));
      where.push(`b.end_at >= $${args.length}::timestamptz`);
    }
    if (req.query.to) {
      args.push(timestamp.parse(req.query.to));
      where.push(`b.start_at <= $${args.length}::timestamptz`);
    }
    if (req.query.search) {
      args.push(`%${String(req.query.search).trim()}%`);
      where.push(`(f.name ILIKE $${args.length} OR f.village ILIKE $${args.length} OR e.name ILIKE $${args.length} OR COALESCE(o.name, '') ILIKE $${args.length} OR COALESCE(b.group_name, '') ILIKE $${args.length})`);
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const countRes = await query(
      `SELECT COUNT(*)::int AS total
       FROM bookings b
       JOIN farmers f ON f.id = b.farmer_id
       JOIN equipment e ON e.id = b.equipment_id
       LEFT JOIN operators o ON o.id = b.operator_id
       ${whereSql}`,
      args
    );
    res.setHeader('X-Total-Count', String(countRes.rows[0].total));

    const lim = parseLimit(req.query.limit, 100);
    const off = parseOffset(req.query.offset);
    args.push(lim, off);

    const r = await query(
      `SELECT
         b.*,
         f.name AS farmer_name,
         f.phone AS farmer_phone,
         f.village AS farmer_village,
         fl.name AS field_name,
         fl.crop AS field_crop,
         fl.area_acres AS field_area_acres,
         e.name AS equipment_name,
         e.category AS equipment_category,
         e.registration_number AS equipment_registration,
         e.status AS equipment_status,
         e.billing_unit AS equipment_billing_unit,
         e.rate_paise AS equipment_rate_paise,
         o.name AS operator_name,
         o.phone AS operator_phone,
         j.id AS job_id,
         j.farmer_confirmed AS job_farmer_confirmed,
         inv.id AS invoice_id
       FROM bookings b
       JOIN farmers f ON f.id = b.farmer_id
       LEFT JOIN fields fl ON fl.id = b.field_id
       JOIN equipment e ON e.id = b.equipment_id
       LEFT JOIN operators o ON o.id = b.operator_id
       LEFT JOIN jobs j ON j.booking_id = b.id
       LEFT JOIN invoices inv ON inv.booking_id = b.id
       ${whereSql}
       ORDER BY b.start_at DESC
       LIMIT $${args.length - 1} OFFSET $${args.length}`,
      args
    );
    return r.rows;
  })
);

router.post(
  '/bookings',
  office,
  handle(
    z.object({
      farmer_id: id,
      field_id: id.nullable().optional(),
      equipment_id: id,
      operator_id: id.nullable().optional(),
      start_at: timestamp,
      end_at: timestamp,
      group_name: note,
      notes: note,
      priority: z.number().int().min(0).max(10).optional(),
    }),
    async (_req, b) => {
      if (new Date(b.end_at) <= new Date(b.start_at)) fail(400, 'end_at must follow start_at');
      return transaction(async (c) => {
        if (b.field_id) {
          const f = await get(c, 'SELECT farmer_id FROM fields WHERE id = $1', [b.field_id]);
          if (String(f.farmer_id) !== String(b.farmer_id)) {
            fail(400, 'Field belongs to another farmer');
          }
        }
        if (b.operator_id) {
          const op = await get(c, 'SELECT active FROM operators WHERE id = $1', [b.operator_id]);
          if (!op.active) fail(409, 'Selected operator is inactive');
        }
        return (
          await c.query(
            'INSERT INTO bookings(farmer_id, field_id, equipment_id, operator_id, start_at, end_at, group_name, priority, notes) VALUES($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *',
            [
              b.farmer_id,
              b.field_id ?? null,
              b.equipment_id,
              b.operator_id ?? null,
              b.start_at,
              b.end_at,
              b.group_name ?? null,
              b.priority ?? 0,
              b.notes ?? null,
            ]
          )
        ).rows[0];
      });
    }
  )
);

router.patch(
  '/bookings/:id',
  managers,
  handle(
    z.object({
      status: z.enum(['requested', 'confirmed', 'in_progress', 'completed', 'cancelled']),
      operator_id: id.nullable().optional(),
      notes: note,
    }),
    async (req, b) =>
      transaction(async (c) => {
        const booking = await get(c, 'SELECT * FROM bookings WHERE id = $1 FOR UPDATE', [
          id.parse(req.params.id),
        ]);
        const transitions = {
          requested: ['confirmed', 'cancelled'],
          confirmed: ['in_progress', 'cancelled'],
          in_progress: ['completed', 'cancelled'],
          completed: [],
          cancelled: [],
        };
        if (booking.status !== b.status && !transitions[booking.status].includes(b.status)) {
          fail(409, 'Invalid status transition');
        }
        if (booking.status === b.status && !['requested', 'confirmed'].includes(b.status)) {
          fail(409, 'Booking is finalized');
        }
        if (b.status === 'completed') fail(409, 'Use job completion endpoint');
        if (['confirmed', 'in_progress'].includes(b.status)) {
          const e = await get(
            c,
            'SELECT status, rate_paise, billing_unit FROM equipment WHERE id = $1 FOR UPDATE',
            [booking.equipment_id]
          );
          if (e.status !== 'available') fail(409, 'Equipment unavailable');
          await c.query(
            'UPDATE bookings SET agreed_rate_paise = COALESCE(agreed_rate_paise, $2), agreed_billing_unit = COALESCE(agreed_billing_unit, $3) WHERE id = $1',
            [booking.id, e.rate_paise, e.billing_unit]
          );
          const opId = b.operator_id === undefined ? booking.operator_id : b.operator_id;
          if (opId) {
            const op = await get(c, 'SELECT active FROM operators WHERE id = $1', [opId]);
            if (!op.active) fail(409, 'Operator inactive');
          }
        }
        return (
          await c.query(
            `UPDATE bookings
             SET status = $2,
                 operator_id = CASE WHEN $5::boolean THEN $3 ELSE operator_id END,
                 notes = COALESCE($4, notes),
                 needs_rescheduling = CASE WHEN $2 = 'cancelled' THEN false ELSE needs_rescheduling END,
                 actual_start_at = CASE WHEN $2 = 'in_progress' THEN COALESCE(actual_start_at, now()) ELSE actual_start_at END
             WHERE id = $1
             RETURNING *`,
            [booking.id, b.status, b.operator_id ?? null, b.notes ?? null, b.operator_id !== undefined]
          )
        ).rows[0];
      })
  )
);

router.patch(
  '/bookings/:id/reschedule',
  managers,
  handle(
    z.object({
      start_at: timestamp,
      end_at: timestamp,
      equipment_id: id,
      operator_id: id.nullable().optional(),
    }),
    async (req, b) =>
      transaction(async (c) => {
        if (new Date(b.end_at) <= new Date(b.start_at)) fail(400, 'Invalid time range');
        const old = await get(c, 'SELECT * FROM bookings WHERE id = $1 FOR UPDATE', [
          id.parse(req.params.id),
        ]);
        if (old.status !== 'confirmed') fail(409, 'Only confirmed bookings can be rescheduled');
        const e = await get(c, 'SELECT * FROM equipment WHERE id = $1 FOR UPDATE', [b.equipment_id]);
        if (e.status !== 'available' || e.billing_unit !== old.agreed_billing_unit) {
          fail(409, 'Incompatible or unavailable equipment');
        }
        const nextOpId = b.operator_id === undefined ? old.operator_id : b.operator_id;
        if (nextOpId) {
          const op = await get(c, 'SELECT active FROM operators WHERE id = $1', [nextOpId]);
          if (!op.active) fail(409, 'Operator inactive');
        }
        return (
          await c.query(
            'UPDATE bookings SET start_at = $2, end_at = $3, equipment_id = $4, operator_id = $5, needs_rescheduling = false WHERE id = $1 RETURNING *',
            [old.id, b.start_at, b.end_at, b.equipment_id, nextOpId ?? null]
          )
        ).rows[0];
      })
  )
);

router.get(
  '/schedules',
  allRoles,
  handle(null, async (req) => {
    const args = [];
    const where = ["b.status IN ('confirmed', 'in_progress')"];
    if (req.user.role === 'operator') {
      if (!req.user.operator_id) return [];
      args.push(req.user.operator_id);
      where.push(`b.operator_id = $${args.length}`);
    } else if (req.query.operator_id) {
      args.push(id.parse(req.query.operator_id));
      where.push(`b.operator_id = $${args.length}`);
    }
    if (req.query.equipment_id) {
      args.push(id.parse(req.query.equipment_id));
      where.push(`b.equipment_id = $${args.length}`);
    }
    if (req.query.from) {
      args.push(timestamp.parse(req.query.from));
      where.push(`b.end_at >= $${args.length}::timestamptz`);
    }
    if (req.query.to) {
      args.push(timestamp.parse(req.query.to));
      where.push(`b.start_at <= $${args.length}::timestamptz`);
    }
    return (
      await query(
        `SELECT b.*,
                f.name AS farmer_name, f.village AS farmer_village, f.phone AS farmer_phone,
                e.name AS equipment_name, e.category AS equipment_category, e.status AS equipment_status,
                o.name AS operator_name,
                fl.name AS field_name, fl.crop AS field_crop
         FROM bookings b
         JOIN farmers f ON f.id = b.farmer_id
         JOIN equipment e ON e.id = b.equipment_id
         LEFT JOIN operators o ON o.id = b.operator_id
         LEFT JOIN fields fl ON fl.id = b.field_id
         WHERE ${where.join(' AND ')}
         ORDER BY b.start_at
         LIMIT 300`,
        args
      )
    ).rows;
  })
);

// ---------------------------------------------------------------------------
// Jobs
// ---------------------------------------------------------------------------
router.get(
  '/jobs',
  allRoles,
  handle(null, async (req) => {
    const where = [];
    const args = [];
    if (req.user.role === 'operator') {
      if (!req.user.operator_id) return [];
      args.push(req.user.operator_id);
      where.push(`b.operator_id = $${args.length}`);
    }
    if (req.query.equipment_id) {
      args.push(id.parse(req.query.equipment_id));
      where.push(`b.equipment_id = $${args.length}`);
    }
    if (req.query.farmer_confirmed === 'true' || req.query.farmer_confirmed === 'false') {
      args.push(req.query.farmer_confirmed === 'true');
      where.push(`j.farmer_confirmed = $${args.length}`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const r = await query(
      `SELECT
         j.*,
         (j.end_meter - j.start_meter - j.downtime_hours)::numeric(12,2) AS billable_hours,
         b.farmer_id, b.equipment_id, b.operator_id, b.start_at, b.end_at,
         b.agreed_rate_paise, b.agreed_billing_unit, b.status AS booking_status,
         f.name AS farmer_name, f.village AS farmer_village,
         e.name AS equipment_name, e.category AS equipment_category,
         o.name AS operator_name,
         inv.id AS invoice_id, inv.total_paise AS invoice_total_paise
       FROM jobs j
       JOIN bookings b ON b.id = j.booking_id
       JOIN farmers f ON f.id = b.farmer_id
       JOIN equipment e ON e.id = b.equipment_id
       LEFT JOIN operators o ON o.id = b.operator_id
       LEFT JOIN invoices inv ON inv.booking_id = b.id
       ${whereSql}
       ORDER BY j.completed_at DESC
       LIMIT 200`,
      args
    );
    return r.rows;
  })
);

router.post(
  '/jobs/:id/complete',
  allRoles,
  handle(
    z.object({
      start_meter: z.number().nonnegative(),
      end_meter: z.number().nonnegative(),
      area_acres: optionalNonNeg,
      downtime_hours: z.number().nonnegative().default(0),
      farmer_confirmed: z.boolean().default(false),
      photo_url: z.string().url().nullable().optional(),
      notes: note,
    }),
    async (req, b) =>
      transaction(async (c) => {
        if (b.end_meter < b.start_meter) fail(400, 'Invalid meter readings');
        if (b.downtime_hours > b.end_meter - b.start_meter) {
          fail(400, 'Downtime exceeds meter difference');
        }
        const booking = await get(c, 'SELECT * FROM bookings WHERE id = $1 FOR UPDATE', [
          id.parse(req.params.id),
        ]);
        if (req.user.role === 'operator') {
          if (!req.user.operator_id || String(booking.operator_id) !== String(req.user.operator_id)) {
            fail(403, 'You can only complete jobs assigned to you');
          }
        }
        if (booking.status !== 'in_progress') fail(409, 'Booking must be in progress');
        const job = (
          await c.query(
            'INSERT INTO jobs(booking_id, start_meter, end_meter, area_acres, downtime_hours, farmer_confirmed, photo_url, notes) VALUES($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *',
            [
              booking.id,
              b.start_meter,
              b.end_meter,
              b.area_acres ?? null,
              b.downtime_hours,
              b.farmer_confirmed,
              b.photo_url ?? null,
              b.notes ?? null,
            ]
          )
        ).rows[0];
        await c.query("UPDATE bookings SET status = 'completed', needs_rescheduling = false WHERE id = $1", [
          booking.id,
        ]);
        await c.query('UPDATE equipment SET engine_hours = GREATEST(engine_hours, $2) WHERE id = $1', [
          booking.equipment_id,
          b.end_meter,
        ]);
        return job;
      })
  )
);

router.patch(
  '/jobs/:id',
  managers,
  handle(
    z
      .object({
        farmer_confirmed: z.boolean(),
        area_acres: z.number().nonnegative().nullable(),
        downtime_hours: z.number().nonnegative(),
        notes: note,
      })
      .partial()
      .strict(),
    async (req, b) =>
      transaction(async (c) => {
        const jid = id.parse(req.params.id);
        const existing = await get(c, 'SELECT * FROM jobs WHERE id = $1 FOR UPDATE', [jid]);
        const invExists = await c.query('SELECT 1 FROM invoices WHERE booking_id = $1', [
          existing.booking_id,
        ]);
        if (invExists.rowCount) fail(409, 'Cannot modify job after invoice has been issued');

        const nextDowntime = b.downtime_hours ?? Number(existing.downtime_hours);
        if (nextDowntime > Number(existing.end_meter) - Number(existing.start_meter)) {
          fail(400, 'Downtime exceeds meter difference');
        }
        return (
          await c.query(
            `UPDATE jobs
             SET farmer_confirmed = COALESCE($2, farmer_confirmed),
                 area_acres = CASE WHEN $5::boolean THEN $3 ELSE area_acres END,
                 downtime_hours = $4,
                 notes = COALESCE($6, notes)
             WHERE id = $1
             RETURNING *`,
            [
              jid,
              b.farmer_confirmed ?? null,
              b.area_acres ?? null,
              nextDowntime,
              b.area_acres !== undefined,
              b.notes ?? null,
            ]
          )
        ).rows[0];
      })
  )
);

// ---------------------------------------------------------------------------
// Fuel Logs
// ---------------------------------------------------------------------------
router.get(
  '/fuel-logs',
  allRoles,
  handle(null, async (req) => {
    const where = [];
    const args = [];
    if (req.user.role === 'operator') {
      if (!req.user.operator_id) return [];
      args.push(req.user.operator_id);
      where.push(`b.operator_id = $${args.length}`);
    }
    if (req.query.equipment_id) {
      args.push(id.parse(req.query.equipment_id));
      where.push(`fl.equipment_id = $${args.length}`);
    }
    if (req.query.job_id) {
      args.push(id.parse(req.query.job_id));
      where.push(`fl.job_id = $${args.length}`);
    }
    if (req.query.from) {
      args.push(timestamp.parse(req.query.from));
      where.push(`fl.filled_at >= $${args.length}::timestamptz`);
    }
    if (req.query.to) {
      args.push(timestamp.parse(req.query.to));
      where.push(`fl.filled_at <= $${args.length}::timestamptz`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    return (
      await query(
        `SELECT
           fl.*,
           e.name AS equipment_name,
           e.category AS equipment_category,
           e.registration_number AS equipment_registration,
           j.booking_id,
           f.name AS farmer_name
         FROM fuel_logs fl
         JOIN equipment e ON e.id = fl.equipment_id
         LEFT JOIN jobs j ON j.id = fl.job_id
         LEFT JOIN bookings b ON b.id = j.booking_id
         LEFT JOIN farmers f ON f.id = b.farmer_id
         ${whereSql}
         ORDER BY fl.filled_at DESC
         LIMIT 200`,
        args
      )
    ).rows;
  })
);

router.get(
  '/fuel-logs/summary',
  office,
  handle(null, async () => {
    const [totals, byEquipment] = await Promise.all([
      query(
        'SELECT COALESCE(SUM(litres), 0)::numeric(12,3) AS total_litres, COALESCE(SUM(cost_paise), 0)::bigint AS total_cost_paise, COUNT(*)::int AS log_count FROM fuel_logs'
      ),
      query(
        `SELECT e.id AS equipment_id, e.name AS equipment_name, e.category,
                COALESCE(SUM(fl.litres), 0)::numeric(12,3) AS total_litres,
                COALESCE(SUM(fl.cost_paise), 0)::bigint AS total_cost_paise,
                COUNT(fl.id)::int AS log_count
         FROM equipment e
         LEFT JOIN fuel_logs fl ON fl.equipment_id = e.id
         GROUP BY e.id
         ORDER BY total_cost_paise DESC, e.name ASC`
      ),
    ]);
    return { totals: totals.rows[0], by_equipment: byEquipment.rows };
  })
);

router.post(
  '/fuel-logs',
  allRoles,
  handle(
    z.object({
      equipment_id: id,
      job_id: id.nullable().optional(),
      litres: z.number().positive(),
      cost_paise: money,
      filled_at: timestamp.optional(),
      notes: note,
    }),
    async (req, b) =>
      transaction(async (c) => {
        if (b.job_id) {
          const j = await get(
            c,
            'SELECT b.equipment_id, b.operator_id FROM jobs j JOIN bookings b ON b.id = j.booking_id WHERE j.id = $1',
            [b.job_id]
          );
          if (String(j.equipment_id) !== String(b.equipment_id)) {
            fail(400, 'Job belongs to another equipment');
          }
          if (
            req.user.role === 'operator' &&
            (!req.user.operator_id || String(j.operator_id) !== String(req.user.operator_id))
          ) {
            fail(403, 'You can only log fuel for your assigned jobs');
          }
        } else if (req.user.role === 'operator') {
          fail(403, 'Operators must link fuel logs to their assigned job');
        }
        const ratePerLitre = b.litres > 0 ? Math.round(b.cost_paise / b.litres) : null;
        return (
          await c.query(
            'INSERT INTO fuel_logs(equipment_id, job_id, litres, cost_paise, filled_at, notes, rate_per_litre_paise) VALUES($1, $2, $3, $4, COALESCE($5::timestamptz, now()), $6, $7) RETURNING *',
            [
              b.equipment_id,
              b.job_id ?? null,
              b.litres,
              b.cost_paise,
              b.filled_at ?? null,
              b.notes ?? null,
              ratePerLitre,
            ]
          )
        ).rows[0];
      })
  )
);

// ---------------------------------------------------------------------------
// Small Tools & Rentals
// ---------------------------------------------------------------------------
router.get(
  '/tools',
  office,
  handle(null, async () =>
    (
      await query(
        `SELECT
           t.*,
           ar.id AS active_rental_id,
           ar.farmer_id AS borrower_id,
           ar.farmer_name AS borrower_name,
           ar.farmer_phone AS borrower_phone,
           ar.checkout_at,
           ar.due_at,
           ar.deposit_paise AS active_deposit_paise,
           (ar.id IS NOT NULL AND ar.due_at < now()) AS is_overdue
         FROM tools t
         LEFT JOIN LATERAL (
           SELECT tr.id, tr.farmer_id, tr.checkout_at, tr.due_at, tr.deposit_paise,
                  f.name AS farmer_name, f.phone AS farmer_phone
           FROM tool_rentals tr
           JOIN farmers f ON f.id = tr.farmer_id
           WHERE tr.tool_id = t.id AND tr.returned_at IS NULL
           LIMIT 1
         ) ar ON true
         ORDER BY t.id`
      )
    ).rows
  )
);

router.post(
  '/tools',
  managers,
  handle(
    z.object({ name, description: note, rate_paise: money.default(30000) }),
    async (_req, b) =>
      (
        await query('INSERT INTO tools(name, description, rate_paise) VALUES($1, $2, $3) RETURNING *', [
          b.name,
          b.description ?? null,
          b.rate_paise,
        ])
      ).rows[0]
  )
);

router.get(
  '/tools/rentals',
  office,
  handle(null, async (req) => {
    const where = [];
    const args = [];
    if (req.query.active === 'true') where.push('tr.returned_at IS NULL');
    if (req.query.active === 'false') where.push('tr.returned_at IS NOT NULL');
    if (req.query.overdue === 'true') where.push('tr.returned_at IS NULL AND tr.due_at < now()');
    if (req.query.farmer_id) {
      args.push(id.parse(req.query.farmer_id));
      where.push(`tr.farmer_id = $${args.length}`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    return (
      await query(
        `SELECT
           tr.*,
           t.name AS tool_name,
           t.rate_paise AS tool_rate_paise,
           f.name AS farmer_name,
           f.phone AS farmer_phone,
           f.village AS farmer_village,
           (tr.returned_at IS NULL AND tr.due_at < now()) AS is_overdue,
           CASE
             WHEN tr.returned_at IS NULL AND tr.due_at < now()
               THEN GREATEST(1, CEIL(EXTRACT(EPOCH FROM (now() - tr.due_at)) / 86400.0))::int
             ELSE 0
           END AS days_overdue
         FROM tool_rentals tr
         JOIN tools t ON t.id = tr.tool_id
         JOIN farmers f ON f.id = tr.farmer_id
         ${whereSql}
         ORDER BY tr.checkout_at DESC
         LIMIT 200`,
        args
      )
    ).rows;
  })
);

router.post(
  '/tools/checkout',
  office,
  handle(
    z.object({
      tool_id: id,
      farmer_id: id,
      due_at: timestamp,
      condition_out: note,
      deposit_paise: money.default(100000),
    }),
    async (_req, b) =>
      transaction(async (c) => {
        if (new Date(b.due_at) <= new Date()) fail(400, 'Due date must be in future');
        const tool = await get(c, 'SELECT * FROM tools WHERE id = $1 FOR UPDATE', [b.tool_id]);
        if (!tool.available) fail(409, 'Tool unavailable');
        const rental = (
          await c.query(
            'INSERT INTO tool_rentals(tool_id, farmer_id, due_at, condition_out, deposit_paise) VALUES($1, $2, $3, $4, $5) RETURNING *',
            [b.tool_id, b.farmer_id, b.due_at, b.condition_out ?? null, b.deposit_paise]
          )
        ).rows[0];
        await c.query('UPDATE tools SET available = false WHERE id = $1', [b.tool_id]);
        return rental;
      })
  )
);

router.post(
  '/tools/return',
  office,
  handle(
    z.object({
      rental_id: id,
      condition_in: note,
      late_fee_paise: money.default(0),
      damage_fee_paise: money.default(0),
    }),
    async (_req, b) =>
      transaction(async (c) => {
        const rental = await get(c, 'SELECT * FROM tool_rentals WHERE id = $1 FOR UPDATE', [
          b.rental_id,
        ]);
        if (rental.returned_at) fail(409, 'Tool already returned');
        const refund = Math.max(0, Number(rental.deposit_paise) - b.late_fee_paise - b.damage_fee_paise);
        const row = (
          await c.query(
            'UPDATE tool_rentals SET returned_at = now(), condition_in = $2, late_fee_paise = $3, damage_fee_paise = $4, refund_paise = $5 WHERE id = $1 RETURNING *',
            [b.rental_id, b.condition_in ?? null, b.late_fee_paise, b.damage_fee_paise, refund]
          )
        ).rows[0];
        await c.query('UPDATE tools SET available = true WHERE id = $1', [rental.tool_id]);
        return row;
      })
  )
);

// ---------------------------------------------------------------------------
// Maintenance & Alerts
// ---------------------------------------------------------------------------
router.get(
  '/maintenance',
  office,
  handle(null, async (req) => {
    const where = [];
    const args = [];
    if (req.query.equipment_id) {
      args.push(id.parse(req.query.equipment_id));
      where.push(`m.equipment_id = $${args.length}`);
    }
    if (req.query.kind && ['service', 'breakdown', 'repair'].includes(String(req.query.kind))) {
      args.push(String(req.query.kind));
      where.push(`m.kind = $${args.length}`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    return (
      await query(
        `SELECT m.*, e.name AS equipment_name, e.category AS equipment_category, e.registration_number, e.status AS equipment_status
         FROM maintenance m
         JOIN equipment e ON e.id = m.equipment_id
         ${whereSql}
         ORDER BY m.recorded_at DESC
         LIMIT 200`,
        args
      )
    ).rows;
  })
);

router.post(
  '/maintenance',
  managers,
  handle(
    z.object({
      equipment_id: id,
      kind: z.enum(['service', 'breakdown', 'repair']),
      notes: note,
      mechanic: note,
      cost_paise: money.default(0),
      at_engine_hours: optionalNonNeg,
      set_maintenance: z.boolean().optional(),
    }),
    async (_req, b) =>
      transaction(async (c) => {
        await get(c, 'SELECT id, status FROM equipment WHERE id = $1 FOR UPDATE', [b.equipment_id]);
        const row = (
          await c.query(
            'INSERT INTO maintenance(equipment_id, kind, notes, mechanic, cost_paise, at_engine_hours) VALUES($1, $2, $3, $4, $5, $6) RETURNING *',
            [
              b.equipment_id,
              b.kind,
              b.notes ?? null,
              b.mechanic ?? null,
              b.cost_paise,
              b.at_engine_hours ?? null,
            ]
          )
        ).rows[0];
        if (b.kind === 'breakdown') {
          await c.query("UPDATE equipment SET status = 'maintenance' WHERE id = $1", [b.equipment_id]);
          await c.query(
            "UPDATE bookings SET needs_rescheduling = true WHERE equipment_id = $1 AND status IN ('confirmed', 'in_progress')",
            [b.equipment_id]
          );
        } else if (b.kind === 'repair') {
          await c.query("UPDATE equipment SET status = 'available' WHERE id = $1", [b.equipment_id]);
        } else if (b.kind === 'service' && b.set_maintenance) {
          await c.query("UPDATE equipment SET status = 'maintenance' WHERE id = $1", [b.equipment_id]);
          await c.query(
            "UPDATE bookings SET needs_rescheduling = true WHERE equipment_id = $1 AND status IN ('confirmed', 'in_progress')",
            [b.equipment_id]
          );
        }
        return row;
      })
  )
);

router.get(
  '/alerts/maintenance',
  managers,
  handle(null, async () =>
    (
      await query(
        `SELECT b.*, f.name AS farmer_name, f.phone AS farmer_phone, f.village AS farmer_village,
                e.name AS equipment_name, e.category AS equipment_category, e.status AS equipment_status,
                o.name AS operator_name
         FROM bookings b
         JOIN farmers f ON f.id = b.farmer_id
         JOIN equipment e ON e.id = b.equipment_id
         LEFT JOIN operators o ON o.id = b.operator_id
         WHERE b.needs_rescheduling = true AND b.status IN ('confirmed', 'in_progress')
         ORDER BY b.start_at`
      )
    ).rows
  )
);

// ---------------------------------------------------------------------------
// Spare Parts & Usage History
// ---------------------------------------------------------------------------
router.get(
  '/spare-parts',
  office,
  handle(null, async (req) => {
    const where = [];
    const args = [];
    if (req.query.low_stock === 'true') where.push('sp.quantity <= sp.reorder_level');
    if (req.query.search) {
      args.push(`%${String(req.query.search).trim()}%`);
      where.push(`(sp.name ILIKE $${args.length} OR COALESCE(sp.category, '') ILIKE $${args.length})`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    return (
      await query(
        `SELECT sp.*, (sp.quantity <= sp.reorder_level) AS is_low_stock
         FROM spare_parts sp
         ${whereSql}
         ORDER BY (sp.quantity <= sp.reorder_level) DESC, sp.name ASC`,
        args
      )
    ).rows;
  })
);

router.post(
  '/spare-parts',
  managers,
  handle(
    z.object({
      name,
      quantity: z.number().int().nonnegative().default(0),
      reorder_level: z.number().int().nonnegative().default(0),
      category: note,
      unit: z.string().trim().min(1).max(30).default('pcs'),
      unit_cost_paise: money.default(0),
    }),
    async (_req, b) =>
      (
        await query(
          'INSERT INTO spare_parts(name, quantity, reorder_level, category, unit, unit_cost_paise) VALUES($1, $2, $3, $4, $5, $6) RETURNING *',
          [b.name, b.quantity, b.reorder_level, b.category ?? null, b.unit, b.unit_cost_paise]
        )
      ).rows[0]
  )
);

router.get(
  '/spare-parts/usage',
  office,
  handle(null, async () =>
    (
      await query(
        `SELECT u.*, sp.name AS part_name, sp.unit, e.name AS equipment_name, m.kind AS maintenance_kind
         FROM spare_part_usage u
         JOIN spare_parts sp ON sp.id = u.spare_part_id
         LEFT JOIN equipment e ON e.id = u.equipment_id
         LEFT JOIN maintenance m ON m.id = u.maintenance_id
         ORDER BY u.used_at DESC
         LIMIT 200`
      )
    ).rows
  )
);

router.post(
  '/spare-parts/:id/usage',
  managers,
  handle(
    z.object({
      quantity_used: z.number().int().positive(),
      equipment_id: id.nullable().optional(),
      maintenance_id: id.nullable().optional(),
      notes: note,
    }),
    async (req, b) =>
      transaction(async (c) => {
        const partId = id.parse(req.params.id);
        const part = await get(c, 'SELECT * FROM spare_parts WHERE id = $1 FOR UPDATE', [partId]);
        if (part.quantity < b.quantity_used) {
          fail(409, `Insufficient stock for ${part.name} (available: ${part.quantity})`);
        }
        await c.query('UPDATE spare_parts SET quantity = quantity - $2 WHERE id = $1', [
          partId,
          b.quantity_used,
        ]);
        const usage = (
          await c.query(
            'INSERT INTO spare_part_usage(spare_part_id, equipment_id, maintenance_id, quantity_used, notes) VALUES($1, $2, $3, $4, $5) RETURNING *',
            [partId, b.equipment_id ?? null, b.maintenance_id ?? null, b.quantity_used, b.notes ?? null]
          )
        ).rows[0];
        return { ...usage, remaining_quantity: part.quantity - b.quantity_used };
      })
  )
);

// ---------------------------------------------------------------------------
// Invoices & Payments
// ---------------------------------------------------------------------------
router.post(
  '/invoices',
  office,
  handle(
    z.object({ booking_id: id, discount_paise: money.default(0) }),
    async (req, b) => {
      if (b.discount_paise > 0 && !['owner', 'manager'].includes(req.user.role)) {
        fail(403, 'Only owners and managers can apply invoice discounts');
      }
      return transaction(async (c) => {
        const booking = await get(
          c,
          'SELECT b.*, j.start_meter, j.end_meter, j.downtime_hours, j.area_acres, j.farmer_confirmed FROM bookings b JOIN jobs j ON j.booking_id = b.id WHERE b.id = $1 FOR UPDATE OF b',
          [b.booking_id]
        );
        if (booking.status !== 'completed') fail(409, 'Job must be completed first');
        if (!booking.farmer_confirmed || booking.agreed_rate_paise === null) {
          fail(409, 'Verified job and agreed rate required');
        }
        const rate = Number(booking.agreed_rate_paise);
        let units;
        if (booking.agreed_billing_unit === 'hour') {
          units = Number(booking.end_meter) - Number(booking.start_meter) - Number(booking.downtime_hours);
        } else if (booking.agreed_billing_unit === 'acre') {
          if (booking.area_acres === null || booking.area_acres === undefined) {
            fail(400, 'Verified area_acres is required for acre-based billing');
          }
          units = Number(booking.area_acres);
        } else {
          units = Math.ceil((new Date(booking.end_at) - new Date(booking.start_at)) / 86400000);
        }
        const quantity = Math.round(units * 1000);
        if (!Number.isSafeInteger(quantity) || quantity <= 0) {
          fail(400, 'Invalid billable quantity');
        }
        if (!Number.isSafeInteger(rate)) fail(400, 'Rate out of bounds');
        const total = calculateAmountPaise(rate, quantity, b.discount_paise);
        return (
          await c.query(
            'INSERT INTO invoices(booking_id, quantity_thousandths, rate_paise, discount_paise, total_paise) VALUES($1, $2, $3, $4, $5) RETURNING *',
            [b.booking_id, quantity, rate, b.discount_paise, total]
          )
        ).rows[0];
      });
    }
  )
);

router.get(
  '/invoices',
  office,
  handle(null, async (req) => {
    const where = [];
    const args = [];
    if (req.query.farmer_id) {
      args.push(id.parse(req.query.farmer_id));
      where.push(`b.farmer_id = $${args.length}`);
    }
    if (req.query.status === 'paid') where.push('ib.outstanding_paise = 0');
    if (req.query.status === 'partial') where.push('ib.paid_paise > 0 AND ib.outstanding_paise > 0');
    if (req.query.status === 'unpaid') where.push('ib.paid_paise = 0 AND ib.outstanding_paise > 0');
    if (req.query.search) {
      args.push(`%${String(req.query.search).trim()}%`);
      where.push(`(f.name ILIKE $${args.length} OR f.village ILIKE $${args.length} OR e.name ILIKE $${args.length} OR i.id::text = $${args.length})`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    return (
      await query(
        `SELECT
           ib.id, ib.booking_id, ib.total_paise, ib.paid_paise, ib.outstanding_paise,
           i.quantity_thousandths, i.rate_paise, i.discount_paise, i.created_at,
           b.farmer_id, b.equipment_id, b.start_at, b.end_at, b.agreed_billing_unit,
           f.name AS farmer_name, f.phone AS farmer_phone, f.village AS farmer_village,
           e.name AS equipment_name, e.category AS equipment_category,
           j.start_meter, j.end_meter, j.downtime_hours, j.area_acres, j.farmer_confirmed,
           CASE
             WHEN ib.outstanding_paise = 0 THEN 'paid'
             WHEN ib.paid_paise > 0 THEN 'partial'
             ELSE 'unpaid'
           END AS payment_status
         FROM invoice_balances ib
         JOIN invoices i ON i.id = ib.id
         JOIN bookings b ON b.id = ib.booking_id
         JOIN farmers f ON f.id = b.farmer_id
         JOIN equipment e ON e.id = b.equipment_id
         LEFT JOIN jobs j ON j.booking_id = b.id
         ${whereSql}
         ORDER BY ib.id DESC
         LIMIT 200`,
        args
      )
    ).rows;
  })
);

router.get(
  '/invoices/:id',
  office,
  handle(null, async (req) => {
    const invId = id.parse(req.params.id);
    const inv = await get(
      { query },
      `SELECT
         ib.id, ib.booking_id, ib.total_paise, ib.paid_paise, ib.outstanding_paise,
         i.quantity_thousandths, i.rate_paise, i.discount_paise, i.created_at,
         b.farmer_id, b.equipment_id, b.operator_id, b.field_id,
         b.start_at, b.end_at, b.agreed_billing_unit, b.agreed_rate_paise, b.group_name, b.notes AS booking_notes,
         f.name AS farmer_name, f.phone AS farmer_phone, f.village AS farmer_village, f.district AS farmer_district,
         fl.name AS field_name, fl.crop AS field_crop, fl.area_acres AS field_area_acres,
         e.name AS equipment_name, e.category AS equipment_category, e.registration_number AS equipment_registration,
         o.name AS operator_name,
         j.id AS job_id, j.start_meter, j.end_meter, j.downtime_hours, j.area_acres, j.farmer_confirmed, j.completed_at, j.notes AS job_notes,
         CASE
           WHEN ib.outstanding_paise = 0 THEN 'paid'
           WHEN ib.paid_paise > 0 THEN 'partial'
           ELSE 'unpaid'
         END AS payment_status
       FROM invoice_balances ib
       JOIN invoices i ON i.id = ib.id
       JOIN bookings b ON b.id = ib.booking_id
       JOIN farmers f ON f.id = b.farmer_id
       LEFT JOIN fields fl ON fl.id = b.field_id
       JOIN equipment e ON e.id = b.equipment_id
       LEFT JOIN operators o ON o.id = b.operator_id
       LEFT JOIN jobs j ON j.booking_id = b.id
       WHERE ib.id = $1`,
      [invId]
    );
    const payments = await query(
      'SELECT * FROM payments WHERE invoice_id = $1 ORDER BY created_at DESC',
      [invId]
    );
    return { ...inv, payments: payments.rows };
  })
);

router.get(
  '/payments',
  office,
  handle(null, async (req) => {
    const where = [];
    const args = [];
    if (req.query.invoice_id) {
      args.push(id.parse(req.query.invoice_id));
      where.push(`p.invoice_id = $${args.length}`);
    }
    if (req.query.method && ['cash', 'upi', 'credit_adjustment'].includes(String(req.query.method))) {
      args.push(String(req.query.method));
      where.push(`p.method = $${args.length}`);
    }
    if (req.query.farmer_id) {
      args.push(id.parse(req.query.farmer_id));
      where.push(`b.farmer_id = $${args.length}`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    return (
      await query(
        `SELECT p.*, i.booking_id, i.total_paise AS invoice_total_paise,
                f.id AS farmer_id, f.name AS farmer_name, f.village AS farmer_village,
                e.name AS equipment_name
         FROM payments p
         JOIN invoices i ON i.id = p.invoice_id
         JOIN bookings b ON b.id = i.booking_id
         JOIN farmers f ON f.id = b.farmer_id
         JOIN equipment e ON e.id = b.equipment_id
         ${whereSql}
         ORDER BY p.created_at DESC
         LIMIT 200`,
        args
      )
    ).rows;
  })
);

router.post(
  '/payments',
  office,
  handle(
    z.object({
      invoice_id: id,
      amount_paise: z.number().int().safe().positive(),
      method: z.enum(['cash', 'upi', 'credit_adjustment']),
      reference: note,
    }),
    async (_req, b) =>
      transaction(async (c) => {
        const invoice = await get(c, 'SELECT * FROM invoices WHERE id = $1 FOR UPDATE', [
          b.invoice_id,
        ]);
        const totals = await c.query(
          'SELECT COALESCE(SUM(amount_paise), 0)::BIGINT AS paid FROM payments WHERE invoice_id = $1',
          [b.invoice_id]
        );
        if (BigInt(b.amount_paise) > BigInt(invoice.total_paise) - BigInt(totals.rows[0].paid)) {
          fail(409, 'Payment exceeds outstanding balance');
        }
        return (
          await c.query(
            'INSERT INTO payments(invoice_id, amount_paise, method, reference) VALUES($1, $2, $3, $4) RETURNING *',
            [b.invoice_id, b.amount_paise, b.method, b.reference ?? null]
          )
        ).rows[0];
      })
  )
);

// ---------------------------------------------------------------------------
// Analytics Dashboard
// ---------------------------------------------------------------------------
router.get(
  '/analytics/overview',
  managers,
  handle(null, async () => {
    const [
      farmersRes,
      equipmentRes,
      equipmentStatusRes,
      operatorsRes,
      bookingsRes,
      jobsRes,
      billingRes,
      fuelRes,
      maintenanceCostRes,
      alertsRes,
      lowStockRes,
      overdueToolsRes,
      utilizationRes,
      monthlyRevenueRes,
      villageDuesRes,
      serviceDueRes,
    ] = await Promise.all([
      query('SELECT COUNT(*)::int AS count FROM farmers'),
      query('SELECT COUNT(*)::int AS count FROM equipment'),
      query(
        `SELECT
           COUNT(*) FILTER (WHERE e.status = 'maintenance')::int AS maintenance,
           COUNT(*) FILTER (WHERE e.status = 'retired')::int AS retired,
           COUNT(*) FILTER (WHERE e.status = 'available' AND EXISTS(
             SELECT 1 FROM bookings b WHERE b.equipment_id = e.id AND b.status = 'in_progress'
           ))::int AS rented,
           COUNT(*) FILTER (WHERE e.status = 'available' AND NOT EXISTS(
             SELECT 1 FROM bookings b WHERE b.equipment_id = e.id AND b.status = 'in_progress'
           ))::int AS available
         FROM equipment e`
      ),
      query('SELECT COUNT(*)::int AS count FROM operators WHERE active = true'),
      query('SELECT status, COUNT(*)::int AS count FROM bookings GROUP BY status'),
      query('SELECT COUNT(*)::int AS count FROM jobs'),
      query(
        `SELECT COALESCE(SUM(total_paise), 0)::BIGINT AS billed_paise,
                COALESCE(SUM(paid_paise), 0)::BIGINT AS collected_paise,
                COALESCE(SUM(outstanding_paise), 0)::BIGINT AS outstanding_paise
         FROM invoice_balances`
      ),
      query(
        'SELECT COALESCE(SUM(cost_paise), 0)::BIGINT AS cost_paise, COALESCE(SUM(litres), 0)::numeric(12,3) AS litres FROM fuel_logs'
      ),
      query('SELECT COALESCE(SUM(cost_paise), 0)::BIGINT AS cost_paise FROM maintenance'),
      query(
        "SELECT COUNT(*)::int AS count FROM bookings WHERE needs_rescheduling = true AND status IN ('confirmed', 'in_progress')"
      ),
      query('SELECT * FROM spare_parts WHERE quantity <= reorder_level ORDER BY quantity ASC, name ASC'),
      query('SELECT COUNT(*)::int AS count FROM tool_rentals WHERE returned_at IS NULL AND due_at < now()'),
      query(
        `SELECT
           e.id, e.name, e.category, e.status, e.engine_hours, e.service_due_hours,
           COALESCE(j.jobs_completed, 0)::int AS jobs_completed,
           COALESCE(j.hours_worked, 0)::numeric(12,2) AS hours_worked,
           COALESCE(inv.revenue_paise, 0)::bigint AS revenue_paise,
           COALESCE(fl.fuel_cost_paise, 0)::bigint AS fuel_cost_paise
         FROM equipment e
         LEFT JOIN (
           SELECT b.equipment_id,
                  COUNT(*)::int AS jobs_completed,
                  SUM(GREATEST(0, j.end_meter - j.start_meter - j.downtime_hours))::numeric(12,2) AS hours_worked
           FROM jobs j JOIN bookings b ON b.id = j.booking_id
           GROUP BY b.equipment_id
         ) j ON j.equipment_id = e.id
         LEFT JOIN (
           SELECT b.equipment_id, SUM(i.total_paise)::bigint AS revenue_paise
           FROM invoices i JOIN bookings b ON b.id = i.booking_id
           GROUP BY b.equipment_id
         ) inv ON inv.equipment_id = e.id
         LEFT JOIN (
           SELECT equipment_id, SUM(cost_paise)::bigint AS fuel_cost_paise
           FROM fuel_logs
           GROUP BY equipment_id
         ) fl ON fl.equipment_id = e.id
         ORDER BY revenue_paise DESC, jobs_completed DESC, e.name ASC`
      ),
      query(
        `WITH months AS (
           SELECT date_trunc('month', generate_series(now() - interval '5 months', now(), interval '1 month')) AS month
         ),
         rev AS (
           SELECT date_trunc('month', created_at) AS month, SUM(total_paise)::bigint AS billed_paise
           FROM invoices GROUP BY 1
         ),
         col AS (
           SELECT date_trunc('month', created_at) AS month, SUM(amount_paise)::bigint AS collected_paise
           FROM payments GROUP BY 1
         ),
         fuel AS (
           SELECT date_trunc('month', filled_at) AS month, SUM(cost_paise)::bigint AS fuel_paise
           FROM fuel_logs GROUP BY 1
         ),
         mnt AS (
           SELECT date_trunc('month', recorded_at) AS month, SUM(cost_paise)::bigint AS maintenance_paise
           FROM maintenance GROUP BY 1
         )
         SELECT
           to_char(m.month, 'Mon YY') AS label,
           m.month,
           COALESCE(rev.billed_paise, 0)::bigint AS billed_paise,
           COALESCE(col.collected_paise, 0)::bigint AS collected_paise,
           COALESCE(fuel.fuel_paise, 0)::bigint AS fuel_paise,
           COALESCE(mnt.maintenance_paise, 0)::bigint AS maintenance_paise
         FROM months m
         LEFT JOIN rev ON rev.month = m.month
         LEFT JOIN col ON col.month = m.month
         LEFT JOIN fuel ON fuel.month = m.month
         LEFT JOIN mnt ON mnt.month = m.month
         ORDER BY m.month ASC`
      ),
      query(
        `SELECT f.village, COALESCE(SUM(ib.outstanding_paise), 0)::bigint AS outstanding_paise,
                COUNT(DISTINCT f.id)::int AS farmer_count
         FROM invoice_balances ib
         JOIN bookings b ON b.id = ib.booking_id
         JOIN farmers f ON f.id = b.farmer_id
         WHERE ib.outstanding_paise > 0
         GROUP BY f.village
         ORDER BY outstanding_paise DESC
         LIMIT 8`
      ),
      query(
        `SELECT id, name, category, engine_hours, service_due_hours, status
         FROM equipment
         WHERE service_due_hours IS NOT NULL AND engine_hours >= service_due_hours AND status != 'retired'
         ORDER BY (engine_hours - service_due_hours) DESC`
      ),
    ]);

    const activeBookingCount = bookingsRes.rows
      .filter((x) => ['requested', 'confirmed', 'in_progress'].includes(x.status))
      .reduce((acc, x) => acc + x.count, 0);

    return {
      farmer_count: farmersRes.rows[0].count,
      equipment_count: equipmentRes.rows[0].count,
      operator_count: operatorsRes.rows[0].count,
      active_booking_count: activeBookingCount,
      completed_job_count: jobsRes.rows[0].count,
      available_equipment_count: equipmentStatusRes.rows[0].available,
      rented_equipment_count: equipmentStatusRes.rows[0].rented,
      maintenance_equipment_count: equipmentStatusRes.rows[0].maintenance,
      retired_equipment_count: equipmentStatusRes.rows[0].retired,
      fuel_expense_paise: fuelRes.rows[0].cost_paise,
      fuel_litres_total: fuelRes.rows[0].litres,
      maintenance_cost_paise: maintenanceCostRes.rows[0].cost_paise,
      maintenance_alert_count: alertsRes.rows[0].count,
      low_stock_alert_count: lowStockRes.rowCount,
      overdue_tool_count: overdueToolsRes.rows[0].count,
      bookings: bookingsRes.rows,
      billing: billingRes.rows[0],
      equipment_utilization: utilizationRes.rows,
      monthly_revenue: monthlyRevenueRes.rows,
      village_dues: villageDuesRes.rows,
      low_stock_parts: lowStockRes.rows,
      service_due_equipment: serviceDueRes.rows,
    };
  })
);

// ---------------------------------------------------------------------------
// Generic Editable CRUD (PATCH / DELETE) with safe allowlists
// ---------------------------------------------------------------------------
const editable = {
  farmers: {
    name,
    phone: z.string().trim().min(5).max(20),
    village: name,
    district: note,
    notes: note,
  },
  fields: {
    name: note,
    village: name,
    crop: note,
    area_acres: z.number().positive(),
  },
  equipment: {
    name,
    category: name,
    registration_number: note,
    rate_paise: money,
    status: z.enum(['available', 'maintenance', 'retired']),
    billing_unit: z.enum(['hour', 'acre', 'day']),
    service_due_hours: z.number().nonnegative().nullable(),
    engine_hours: z.number().nonnegative(),
  },
  operators: {
    name,
    phone: note,
    active: z.boolean(),
  },
  tools: {
    name,
    description: note,
    rate_paise: money,
  },
  'spare-parts': {
    name,
    quantity: z.number().int().nonnegative(),
    reorder_level: z.number().int().nonnegative(),
    category: note,
    unit: z.string().trim().min(1).max(30),
    unit_cost_paise: money,
  },
};

for (const [resource, fields] of Object.entries(editable)) {
  const table = resource === 'spare-parts' ? 'spare_parts' : resource;
  router.patch(
    '/' + resource + '/:id',
    managers,
    handle(z.object(fields).partial().strict(), async (req, b) => {
      const targetId = id.parse(req.params.id);
      const entries = Object.entries(b);
      if (!entries.length) fail(400, 'No changes supplied');

      if (resource === 'equipment' && b.billing_unit !== undefined) {
        const activeBk = await query(
          "SELECT 1 FROM bookings WHERE equipment_id = $1 AND status IN ('confirmed', 'in_progress') LIMIT 1",
          [targetId]
        );
        if (activeBk.rowCount) {
          fail(409, 'Cannot change billing unit while equipment has confirmed or active bookings');
        }
      }

      return get(
        { query },
        'UPDATE ' +
          table +
          ' SET ' +
          entries.map(([k], i) => k + '=$' + (i + 2)).join(',') +
          ' WHERE id=$1 RETURNING *',
        [targetId, ...entries.map(([, v]) => v)]
      );
    })
  );

  router.delete(
    '/' + resource + '/:id',
    managers,
    handle(null, async (req) => {
      try {
        return await get({ query }, 'DELETE FROM ' + table + ' WHERE id=$1 RETURNING id', [
          id.parse(req.params.id),
        ]);
      } catch (e) {
        if (e.code === '23503') fail(409, 'Record has historical references');
        throw e;
      }
    })
  );
}
