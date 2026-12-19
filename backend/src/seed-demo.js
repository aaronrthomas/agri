import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { pool, transaction } from './db.js';

const run = async () => {
  const existing = await pool.query('SELECT COUNT(*)::int AS count FROM farmers');
  if (existing.rows[0].count > 0) {
    console.log('Demo data skipped: farmers table already has records.');
    return;
  }

  await transaction(async (c) => {
    const demoPass = process.env.DEMO_USER_PASSWORD || 'Dharti@12345';
    const hash = await bcrypt.hash(demoPass, 10);

    // Optional sample staff/manager/operator accounts
    await c.query(
      `INSERT INTO users(name, email, password_hash, role) VALUES
        ('Vikram Patel', 'manager@dhartiagri.in', $1, 'manager'),
        ('Pooja Sharma', 'staff@dhartiagri.in', $1, 'staff'),
        ('Ramesh Yadav', 'ramesh.op@dhartiagri.in', $1, 'operator')
       ON CONFLICT (email) DO NOTHING`,
      [hash]
    );
    const opUser = await c.query("SELECT id FROM users WHERE email = 'ramesh.op@dhartiagri.in'");
    const opUserId = opUser.rows[0]?.id ?? null;

    // Farmers across Indore-area villages
    const farmersRes = await c.query(
      `INSERT INTO farmers(name, phone, village, district, notes) VALUES
        ('Rajesh Verma', '9826011001', 'Sanwer', 'Indore', 'Regular wheat & soybean customer'),
        ('Suresh Choudhary', '9826011002', 'Depalpur', 'Indore', 'Group booking coordinator'),
        ('Mahesh Patidar', '9826011003', 'Mhow', 'Indore', 'Prefers morning slots'),
        ('Kailash Rathore', '9826011004', 'Hatod', 'Indore', 'Pays via UPI after harvest'),
        ('Dinesh Malviya', '9826011005', 'Kshipra', 'Indore', 'Holds 18 acres irrigated land'),
        ('Anil Solanki', '9826011006', 'Betma', 'Indore', 'Seasonal straw reaper booking'),
        ('Sunita Bai', '9826011007', 'Sanwer', 'Indore', 'Organic soybean farm'),
        ('Harish Joshi', '9826011008', 'Depalpur', 'Indore', 'Credit customer - khata settled monthly')
       RETURNING id, name, village`
    );
    const f = farmersRes.rows;

    // Fields
    const fieldsRes = await c.query(
      `INSERT INTO fields(farmer_id, name, village, crop, area_acres) VALUES
        ($1, 'North Canal Plot', 'Sanwer', 'Wheat', 8.500),
        ($2, 'East Road Farm', 'Depalpur', 'Soybean', 12.000),
        ($3, 'Hillside Field', 'Mhow', 'Gram', 6.250),
        ($4, 'Wellside Plot A', 'Hatod', 'Wheat', 9.000),
        ($5, 'River Bend Plot', 'Kshipra', 'Soybean', 18.000),
        ($6, 'South Strip', 'Betma', 'Wheat', 7.500),
        ($7, 'Organic Block 1', 'Sanwer', 'Soybean', 4.750),
        ($8, 'Main Highway Farm', 'Depalpur', 'Potato', 10.500)
       RETURNING id, farmer_id`,
      [f[0].id, f[1].id, f[2].id, f[3].id, f[4].id, f[5].id, f[6].id, f[7].id]
    );
    const fl = fieldsRes.rows;

    // Operators
    const opRes = await c.query(
      `INSERT INTO operators(name, phone, active, user_id) VALUES
        ('Ramesh Yadav', '9893012001', true, $1),
        ('Mohan Verma', '9893012002', true, NULL),
        ('Santosh Chauhan', '9893012003', true, NULL),
        ('Deepak Parmar', '9893012004', true, NULL),
        ('Gopal Thakur', '9893012005', false, NULL)
       RETURNING id, name`,
      [opUserId]
    );
    const op = opRes.rows;

    // Equipment
    const eqRes = await c.query(
      `INSERT INTO equipment(name, category, registration_number, status, billing_unit, rate_paise, service_due_hours, engine_hours) VALUES
        ('Mahindra 575 DI Tractor + Rotavator', 'tractor', 'MP-09-AG-1001', 'available', 'hour', 100000, 1250, 1180),
        ('John Deere 5310 Tractor', 'tractor', 'MP-09-AG-1002', 'available', 'hour', 110000, 950, 962),
        ('Sonalika DI 745 Tractor', 'tractor', 'MP-09-AG-1003', 'maintenance', 'hour', 100000, 1100, 1085),
        ('Zero-Till Seed Drill 9-Tyne', 'seed_drill', 'MP-09-SD-2001', 'available', 'acre', 90000, 500, 320),
        ('Multi-Crop Seed Drill', 'seed_drill', 'MP-09-SD-2002', 'available', 'acre', 90000, 500, 410),
        ('Preet 987 Combine Harvester', 'combine_harvester', 'MP-09-CH-3001', 'available', 'acre', 200000, 800, 690),
        ('Kartar Straw Reaper', 'straw_reaper', 'MP-09-SR-4001', 'available', 'day', 350000, 450, 290)
       RETURNING id, name, billing_unit, rate_paise`
    );
    const eq = eqRes.rows;

    // Small Tools
    const toolRes = await c.query(
      `INSERT INTO tools(name, description, available, rate_paise) VALUES
        ('Battery Knapsack Sprayer 16L', 'Rechargeable crop sprayer', false, 30000),
        ('Manual Seed Broadcaster', 'Hand-crank fertilizer and seed spreader', false, 20000),
        ('Brush Cutter ST-450', 'Weed clearing trimmer', true, 40000),
        ('Soil Moisture Meter', 'Digital probe meter', true, 15000),
        ('Power Chaff Cutter', 'Portable fodder cutter', true, 50000)
       RETURNING id`
    );
    const tl = toolRes.rows;

    // Tool Rentals (1 overdue, 1 active, 1 returned)
    await c.query(
      `INSERT INTO tool_rentals(tool_id, farmer_id, checkout_at, due_at, condition_out, deposit_paise) VALUES
        ($1, $2, now() - interval '5 days', now() - interval '2 days', 'Good working condition, full battery', 100000),
        ($3, $4, now() - interval '1 day', now() + interval '2 days', 'Clean hopper, intact straps', 100000)`,
      [tl[0].id, f[2].id, tl[1].id, f[4].id]
    );
    await c.query(
      `INSERT INTO tool_rentals(tool_id, farmer_id, checkout_at, due_at, returned_at, condition_out, condition_in, deposit_paise, late_fee_paise, damage_fee_paise, refund_paise) VALUES
        ($1, $2, now() - interval '14 days', now() - interval '11 days', now() - interval '11 days', 'Good', 'Clean, no damage', 100000, 0, 0, 100000)`,
      [tl[2].id, f[0].id]
    );

    // Spare parts (with low-stock alerts!)
    const partRes = await c.query(
      `INSERT INTO spare_parts(name, quantity, reorder_level, category, unit, unit_cost_paise) VALUES
        ('Rotavator L-Blades (Set of 6)', 3, 8, 'Tillage', 'set', 185000),
        ('Hydraulic Filter 15W40', 2, 5, 'Filters', 'pcs', 75000),
        ('Engine Oil 15W-40 (5L)', 14, 6, 'Lubricants', 'can', 195000),
        ('Combine Cutter Section', 4, 10, 'Harvester', 'pcs', 42000),
        ('V-Belt B-68', 12, 4, 'Belts', 'pcs', 35000),
        ('Seed Drill Metering Tube', 9, 4, 'Seed Drill', 'pcs', 28000)
       RETURNING id`
    );

    // Bookings: historical completed, in_progress, confirmed, confirmed needing reschedule, requested
    const now = new Date();
    const daysAgo = (d, h = 9) => {
      const dt = new Date(now);
      dt.setDate(dt.getDate() - d);
      dt.setHours(h, 0, 0, 0);
      return dt.toISOString();
    };
    const daysAhead = (d, h = 9) => {
      const dt = new Date(now);
      dt.setDate(dt.getDate() + d);
      dt.setHours(h, 0, 0, 0);
      return dt.toISOString();
    };

    // Completed bookings (last 4 months for rich charts)
    const bkDone1 = (
      await c.query(
        `INSERT INTO bookings(farmer_id, field_id, equipment_id, operator_id, start_at, end_at, status, agreed_rate_paise, agreed_billing_unit, notes)
         VALUES($1, $2, $3, $4, $5, $6, 'completed', 100000, 'hour', 'Deep rotavator pass') RETURNING id`,
        [f[0].id, fl[0].id, eq[0].id, op[0].id, daysAgo(45, 7), daysAgo(45, 13)]
      )
    ).rows[0];
    const bkDone2 = (
      await c.query(
        `INSERT INTO bookings(farmer_id, field_id, equipment_id, operator_id, start_at, end_at, status, agreed_rate_paise, agreed_billing_unit, notes)
         VALUES($1, $2, $3, $4, $5, $6, 'completed', 200000, 'acre', 'Soybean harvesting') RETURNING id`,
        [f[1].id, fl[1].id, eq[5].id, op[1].id, daysAgo(28, 8), daysAgo(28, 17)]
      )
    ).rows[0];
    const bkDone3 = (
      await c.query(
        `INSERT INTO bookings(farmer_id, field_id, equipment_id, operator_id, start_at, end_at, status, agreed_rate_paise, agreed_billing_unit, notes)
         VALUES($1, $2, $3, $4, $5, $6, 'completed', 90000, 'acre', 'Zero-till wheat sowing') RETURNING id`,
        [f[3].id, fl[3].id, eq[3].id, op[2].id, daysAgo(12, 7), daysAgo(12, 15)]
      )
    ).rows[0];
    const bkDone4 = (
      await c.query(
        `INSERT INTO bookings(farmer_id, field_id, equipment_id, operator_id, start_at, end_at, status, agreed_rate_paise, agreed_billing_unit, notes)
         VALUES($1, $2, $3, $4, $5, $6, 'completed', 110000, 'hour', 'Heavy ploughing') RETURNING id`,
        [f[4].id, fl[4].id, eq[1].id, op[0].id, daysAgo(5, 8), daysAgo(5, 15)]
      )
    ).rows[0];

    // Active / in_progress booking (makes John Deere show as "rented"!)
    await c.query(
      `INSERT INTO bookings(farmer_id, field_id, equipment_id, operator_id, start_at, end_at, status, agreed_rate_paise, agreed_billing_unit, actual_start_at, notes)
       VALUES($1, $2, $3, $4, $5, $6, 'in_progress', 110000, 'hour', now() - interval '2 hours', 'Morning tillage in progress')`,
      [f[7].id, fl[7].id, eq[1].id, op[0].id, daysAgo(0, 7), daysAhead(0, 18)]
    );

    // Confirmed upcoming bookings (one affected by Sonalika breakdown!)
    await c.query(
      `INSERT INTO bookings(farmer_id, field_id, equipment_id, operator_id, start_at, end_at, status, agreed_rate_paise, agreed_billing_unit, needs_rescheduling, notes)
       VALUES($1, $2, $3, $4, $5, $6, 'confirmed', 100000, 'hour', true, 'Affected by clutch plate breakdown')`,
      [f[5].id, fl[5].id, eq[2].id, op[3].id, daysAhead(1, 8), daysAhead(1, 14)]
    );
    await c.query(
      `INSERT INTO bookings(farmer_id, field_id, equipment_id, operator_id, start_at, end_at, status, agreed_rate_paise, agreed_billing_unit, notes)
       VALUES($1, $2, $3, $4, $5, $6, 'confirmed', 200000, 'acre', 'Confirmed combine harvest slot')`,
      [f[6].id, fl[6].id, eq[5].id, op[1].id, daysAhead(2, 7), daysAhead(2, 16)]
    );

    // Pending requested booking
    await c.query(
      `INSERT INTO bookings(farmer_id, field_id, equipment_id, operator_id, start_at, end_at, status, group_name, notes)
       VALUES($1, $2, $3, NULL, $4, $5, 'requested', 'Sanwer Group A', 'Enquiry received via phone call')`,
      [f[0].id, fl[0].id, eq[4].id, daysAhead(4, 9), daysAhead(4, 15)]
    );

    // Completed Jobs
    const job1 = (
      await c.query(
        `INSERT INTO jobs(booking_id, start_meter, end_meter, area_acres, downtime_hours, farmer_confirmed, notes, completed_at)
         VALUES($1, 1168.0, 1173.5, 8.5, 0.5, true, 'Smooth tillage completed', $2) RETURNING id`,
        [bkDone1.id, daysAgo(45, 13)]
      )
    ).rows[0];
    const job2 = (
      await c.query(
        `INSERT INTO jobs(booking_id, start_meter, end_meter, area_acres, downtime_hours, farmer_confirmed, notes, completed_at)
         VALUES($1, 680.0, 689.0, 12.0, 0.0, true, 'Clean harvest, verified by farmer', $2) RETURNING id`,
        [bkDone2.id, daysAgo(28, 17)]
      )
    ).rows[0];
    const job3 = (
      await c.query(
        `INSERT INTO jobs(booking_id, start_meter, end_meter, area_acres, downtime_hours, farmer_confirmed, notes, completed_at)
         VALUES($1, 312.0, 319.5, 9.0, 0.0, true, 'Uniform sowing spacing', $2) RETURNING id`,
        [bkDone3.id, daysAgo(12, 15)]
      )
    ).rows[0];
    await c.query(
      `INSERT INTO jobs(booking_id, start_meter, end_meter, area_acres, downtime_hours, farmer_confirmed, notes, completed_at)
       VALUES($1, 954.0, 960.5, 11.2, 0.5, true, 'Ready to invoice', $2)`,
      [bkDone4.id, daysAgo(5, 15)]
    );

    // Fuel Logs
    await c.query(
      `INSERT INTO fuel_logs(equipment_id, job_id, litres, cost_paise, rate_per_litre_paise, filled_at, notes) VALUES
        ($1, $2, 32.5, 308750, 9500, $3, 'Indore HP Pump'),
        ($4, $5, 68.0, 646000, 9500, $6, 'Full tank before harvest'),
        ($7, $8, 18.0, 171000, 9500, $9, 'Top-up refill')`,
      [
        eq[0].id, job1.id, daysAgo(45, 7),
        eq[5].id, job2.id, daysAgo(28, 7),
        eq[3].id, job3.id, daysAgo(12, 6),
      ]
    );

    // Maintenance history (including Sonalika breakdown)
    const mntBreakdown = (
      await c.query(
        `INSERT INTO maintenance(equipment_id, kind, notes, mechanic, cost_paise, at_engine_hours, recorded_at) VALUES
          ($1, 'breakdown', 'Clutch plate slipping under load; parts ordered', 'Shankar Garage', 450000, 1085, now() - interval '1 day')
         RETURNING id`,
        [eq[2].id]
      )
    ).rows[0];
    await c.query(
      `INSERT INTO maintenance(equipment_id, kind, notes, mechanic, cost_paise, at_engine_hours, recorded_at) VALUES
        ($1, 'service', '500-hr engine oil & filter change', 'Indore Agri Workshop', 320000, 1150, $2),
        ($3, 'service', 'Harvester blade sharpening and belt check', 'Raju Mechanic', 280000, 675, $4)`,
      [eq[0].id, daysAgo(35, 10), eq[5].id, daysAgo(20, 11)]
    );

    // Spare part usage log
    await c.query(
      `INSERT INTO spare_part_usage(spare_part_id, equipment_id, maintenance_id, quantity_used, notes)
       VALUES($1, $2, $3, 1, 'Replaced during clutch inspection')`,
      [partRes.rows[1].id, eq[2].id, mntBreakdown.id]
    );

    // Invoices (job4 left un-invoiced so user can test generating an invoice immediately!)
    const inv1 = (
      await c.query(
        `INSERT INTO invoices(booking_id, quantity_thousandths, rate_paise, discount_paise, total_paise, created_at)
         VALUES($1, 5000, 100000, 0, 500000, $2) RETURNING id`,
        [bkDone1.id, daysAgo(44, 10)]
      )
    ).rows[0];
    const inv2 = (
      await c.query(
        `INSERT INTO invoices(booking_id, quantity_thousandths, rate_paise, discount_paise, total_paise, created_at)
         VALUES($1, 12000, 200000, 100000, 2300000, $2) RETURNING id`,
        [bkDone2.id, daysAgo(27, 10)]
      )
    ).rows[0];
    await c.query(
      `INSERT INTO invoices(booking_id, quantity_thousandths, rate_paise, discount_paise, total_paise, created_at)
       VALUES($1, 9000, 90000, 0, 810000, $2)`,
      [bkDone3.id, daysAgo(11, 10)]
    );

    // Payments (inv1 paid, inv2 partially paid, inv3 unpaid!)
    await c.query(
      `INSERT INTO payments(invoice_id, amount_paise, method, reference, created_at) VALUES
        ($1, 500000, 'upi', 'UPI-2026-88412', $2),
        ($3, 1200000, 'cash', 'Receipt #104', $4),
        ($3, 500000, 'upi', 'UPI-2026-99104', $5)`,
      [inv1.id, daysAgo(42, 15), inv2.id, daysAgo(25, 11), daysAgo(10, 16)]
    );
  });

  console.log('Demo data seeded successfully for Dharti Agri Rentals.');
  console.log('Demo staff accounts (password from DEMO_USER_PASSWORD or Dharti@12345):');
  console.log('  manager@dhartiagri.in (manager)');
  console.log('  staff@dhartiagri.in (staff)');
  console.log('  ramesh.op@dhartiagri.in (operator)');
};

run()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
