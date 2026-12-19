import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { pool, transaction } from './db.js';

const FARMER_COUNT = Math.max(10, Number(process.env.SEED_FARMER_COUNT || 100));

const FIRST_NAMES = [
  'Rajesh', 'Suresh', 'Mahesh', 'Kailash', 'Dinesh', 'Anil', 'Sunita', 'Harish',
  'Ramesh', 'Mukesh', 'Kamlesh', 'Prakash', 'Vikram', 'Santosh', 'Mohan', 'Gopal',
  'Devendra', 'Ashok', 'Rakesh', 'Naresh', 'Yogesh', 'Bhupendra', 'Jitendra', 'Hemant',
  'Savita', 'Rekha', 'Kavita', 'Geeta', 'Nirmala', 'Laxmi', 'Manoj', 'Deepak',
];
const LAST_NAMES = [
  'Verma', 'Choudhary', 'Patidar', 'Rathore', 'Malviya', 'Solanki', 'Joshi', 'Yadav',
  'Parmar', 'Thakur', 'Prajapati', 'Sharma', 'Patel', 'Tiwari', 'Chauhan', 'Panwar',
];
const VILLAGES = [
  'Sanwer', 'Depalpur', 'Mhow', 'Hatod', 'Kshipra', 'Betma', 'Rau', 'Manglia',
  'Kampel', 'Gautampura', 'Simrol', 'Khudel', 'Dakachya', 'Palda', 'lasudia',
];
const CROPS = ['Wheat', 'Soybean', 'Gram', 'Potato', 'Onion', 'Garlic', 'Maize', 'Mustard'];
const PLOT_PREFIXES = ['North', 'South', 'East', 'West', 'Canal', 'Wellside', 'Highway', 'River'];

const run = async () => {
  const existing = await pool.query('SELECT COUNT(*)::int AS count FROM farmers');
  if (existing.rows[0].count > 0) {
    console.log(`Demo seed skipped: farmers table already has ${existing.rows[0].count} records.`);
    return;
  }

  await transaction(async (c) => {
    const demoPass = process.env.DEMO_USER_PASSWORD || 'Dharti@12345';
    const hash = await bcrypt.hash(demoPass, 10);

    // Sample manager, staff, and operator accounts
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

    // 1. Seed 100 Farmers
    const farmers = [];
    for (let i = 0; i < FARMER_COUNT; i++) {
      const fn = FIRST_NAMES[i % FIRST_NAMES.length];
      const ln = LAST_NAMES[Math.floor(i / FIRST_NAMES.length) % LAST_NAMES.length];
      const suffix = i >= FIRST_NAMES.length * LAST_NAMES.length ? ` ${Math.floor(i / 50) + 1}` : '';
      const name = `${fn} ${ln}${suffix}`;
      const phone = String(9826000000 + i + 1);
      const villageRaw = VILLAGES[i % VILLAGES.length];
      const village = villageRaw.charAt(0).toUpperCase() + villageRaw.slice(1);
      const notes =
        i % 5 === 0
          ? 'Group booking member'
          : i % 4 === 0
          ? 'Pays via UPI after harvest'
          : i % 3 === 0
          ? 'Prefers morning slots'
          : null;
      const res = await c.query(
        'INSERT INTO farmers(name, phone, village, district, notes) VALUES($1, $2, $3, $4, $5) RETURNING id, name, village',
        [name, phone, village, 'Indore', notes]
      );
      farmers.push(res.rows[0]);
    }

    // 2. Seed 120+ Fields linked to Farmers
    const fieldsByFarmer = new Map();
    for (let i = 0; i < farmers.length; i++) {
      const f = farmers[i];
      const plotCount = i % 4 === 0 ? 2 : 1;
      const list = [];
      for (let p = 0; p < plotCount; p++) {
        const plotName = `${PLOT_PREFIXES[(i + p) % PLOT_PREFIXES.length]} Plot ${p + 1}`;
        const crop = CROPS[(i + p * 3) % CROPS.length];
        const area = Number((2.25 + ((i * 7 + p * 3) % 16) * 0.85).toFixed(3));
        const res = await c.query(
          'INSERT INTO fields(farmer_id, name, village, crop, area_acres) VALUES($1, $2, $3, $4, $5) RETURNING id, farmer_id, area_acres',
          [f.id, plotName, f.village, crop, area]
        );
        list.push(res.rows[0]);
      }
      fieldsByFarmer.set(f.id, list);
    }

    // 3. Seed 10 Operators
    const opRows = [
      ['Ramesh Yadav', '9893012001', true, opUserId],
      ['Mohan Verma', '9893012002', true, null],
      ['Santosh Chauhan', '9893012003', true, null],
      ['Deepak Parmar', '9893012004', true, null],
      ['Sanjay Patidar', '9893012005', true, null],
      ['Karan Solanki', '9893012006', true, null],
      ['Arjun Malviya', '9893012007', true, null],
      ['Vijay Rathore', '9893012008', true, null],
      ['Balram Joshi', '9893012009', true, null],
      ['Gopal Thakur', '9893012010', false, null],
    ];
    const operators = [];
    for (const [name, phone, active, uid] of opRows) {
      const r = await c.query(
        'INSERT INTO operators(name, phone, active, user_id) VALUES($1, $2, $3, $4) RETURNING id, name, active',
        [name, phone, active, uid]
      );
      operators.push(r.rows[0]);
    }
    const activeOps = operators.filter((o) => o.active);

    // 4. Seed 12 Equipment items
    const eqRows = [
      ['Mahindra 575 DI Tractor + Rotavator', 'tractor', 'MP-09-AG-1001', 'available', 'hour', 100000, 1250, 1180],
      ['John Deere 5310 Tractor', 'tractor', 'MP-09-AG-1002', 'available', 'hour', 110000, 950, 968],
      ['Sonalika DI 745 Tractor', 'tractor', 'MP-09-AG-1003', 'maintenance', 'hour', 100000, 1100, 1085],
      ['Swaraj 855 FE Tractor', 'tractor', 'MP-09-AG-1004', 'available', 'hour', 105000, 1400, 1320],
      ['Eicher 485 Tractor', 'tractor', 'MP-09-AG-1005', 'retired', 'hour', 90000, 2000, 2140],
      ['Zero-Till Seed Drill 9-Tyne', 'seed_drill', 'MP-09-SD-2001', 'available', 'acre', 90000, 500, 320],
      ['Multi-Crop Seed Drill', 'seed_drill', 'MP-09-SD-2002', 'available', 'acre', 90000, 500, 410],
      ['Happy Seeder 11-Tyne', 'seed_drill', 'MP-09-SD-2003', 'available', 'acre', 95000, 600, 615],
      ['Preet 987 Combine Harvester', 'combine_harvester', 'MP-09-CH-3001', 'available', 'acre', 200000, 800, 690],
      ['Vishal 435 Combine Harvester', 'combine_harvester', 'MP-09-CH-3002', 'available', 'acre', 210000, 900, 740],
      ['Kartar Straw Reaper', 'straw_reaper', 'MP-09-SR-4001', 'available', 'day', 350000, 450, 290],
      ['Jagatjit Straw Reaper Pro', 'straw_reaper', 'MP-09-SR-4002', 'available', 'day', 360000, 500, 310],
    ];
    const equipment = [];
    for (const row of eqRows) {
      const r = await c.query(
        'INSERT INTO equipment(name, category, registration_number, status, billing_unit, rate_paise, service_due_hours, engine_hours) VALUES($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id, name, category, status, billing_unit, rate_paise',
        row
      );
      equipment.push(r.rows[0]);
    }
    const usableEq = equipment.filter((e) => e.status === 'available');

    // 5. Seed 10 Small Tools & 12 Tool Rentals (overdue, active, returned)
    const toolDefs = [
      ['Battery Knapsack Sprayer 16L', 'Rechargeable crop sprayer', false, 30000],
      ['Manual Seed Broadcaster', 'Hand-crank fertilizer and seed spreader', false, 20000],
      ['Brush Cutter ST-450', 'Weed clearing trimmer', false, 40000],
      ['Soil Moisture Meter', 'Digital probe meter', false, 15000],
      ['Power Chaff Cutter', 'Portable fodder cutter', true, 50000],
      ['Submersible Dewatering Pump', 'Portable 2HP field pump', true, 45000],
      ['Grain Moisture Tester', 'Digital mandi moisture meter', true, 25000],
      ['Pruning Saw & Lopper Kit', 'Orchard pruning set', true, 20000],
      ['Laser Land Leveler Receiver', 'Spare field tripod receiver', true, 60000],
      ['Tarpaulin Harvest Sheet 24x18', 'Waterproof grain cover', true, 15000],
    ];
    const tools = [];
    for (const td of toolDefs) {
      const r = await c.query(
        'INSERT INTO tools(name, description, available, rate_paise) VALUES($1, $2, $3, $4) RETURNING id',
        td
      );
      tools.push(r.rows[0]);
    }

    // 2 overdue + 2 active tool rentals
    await c.query(
      `INSERT INTO tool_rentals(tool_id, farmer_id, checkout_at, due_at, condition_out, deposit_paise) VALUES
        ($1, $2, now() - interval '6 days', now() - interval '3 days', 'Full battery, clean nozzle', 100000),
        ($3, $4, now() - interval '5 days', now() - interval '1 day', 'Good working condition', 100000),
        ($5, $6, now() - interval '1 day', now() + interval '2 days', 'Blades sharp, guard intact', 100000),
        ($7, $8, now() - interval '12 hours', now() + interval '3 days', 'Calibrated probe', 100000)`,
      [tools[0].id, farmers[2].id, tools[1].id, farmers[10].id, tools[2].id, farmers[15].id, tools[3].id, farmers[22].id]
    );
    // 8 returned tool rentals
    for (let i = 0; i < 8; i++) {
      const t = tools[(i + 4) % tools.length];
      const f = farmers[(i * 7 + 3) % farmers.length];
      const late = i % 3 === 0 ? 15000 : 0;
      const dmg = i === 5 ? 10000 : 0;
      const refund = 100000 - late - dmg;
      await c.query(
        `INSERT INTO tool_rentals(tool_id, farmer_id, checkout_at, due_at, returned_at, condition_out, condition_in, deposit_paise, late_fee_paise, damage_fee_paise, refund_paise)
         VALUES($1, $2, now() - ($3::int || ' days')::interval, now() - ($4::int || ' days')::interval, now() - ($5::int || ' days')::interval, 'Good', $6, 100000, $7, $8, $9)`,
        [t.id, f.id, 30 + i * 5, 27 + i * 5, 27 + i * 5 - (late ? 1 : 0), dmg ? 'Minor crack' : 'Clean, no damage', late, dmg, refund]
      );
    }

    // 6. Seed 15 Spare Parts (5 low stock)
    const partDefs = [
      ['Rotavator L-Blades (Set of 6)', 3, 8, 'Tillage', 'set', 185000],
      ['Hydraulic Filter 15W40', 2, 5, 'Filters', 'pcs', 75000],
      ['Engine Oil 15W-40 (5L)', 14, 6, 'Lubricants', 'can', 195000],
      ['Combine Cutter Section', 4, 10, 'Harvester', 'pcs', 42000],
      ['V-Belt B-68', 12, 4, 'Belts', 'pcs', 35000],
      ['Seed Drill Metering Tube', 9, 4, 'Seed Drill', 'pcs', 28000],
      ['Fuel Water Separator Filter', 2, 6, 'Filters', 'pcs', 62000],
      ['Air Filter Outer Element', 7, 4, 'Filters', 'pcs', 89000],
      ['Clutch Plate Assembly 11"', 1, 3, 'Transmission', 'pcs', 420000],
      ['Grease Cartridge 400g', 22, 8, 'Lubricants', 'tube', 18000],
      ['Harvester Finger Guard', 11, 5, 'Harvester', 'pcs', 54000],
      ['PTO Universal Joint Cross', 6, 3, 'Driveline', 'pcs', 125000],
      ['Coolant Premix (5L)', 8, 4, 'Lubricants', 'can', 95000],
      ['Tyre Valve Stem Heavy Duty', 16, 6, 'Tyres', 'pcs', 12000],
      ['Alternator Drive Belt', 5, 3, 'Belts', 'pcs', 41000],
    ];
    const parts = [];
    for (const pd of partDefs) {
      const r = await c.query(
        'INSERT INTO spare_parts(name, quantity, reorder_level, category, unit, unit_cost_paise) VALUES($1, $2, $3, $4, $5, $6) RETURNING id',
        pd
      );
      parts.push(r.rows[0]);
    }

    // 7. Seed 100+ Non-overlapping Bookings across 6 months + upcoming week
    const now = new Date();
    const slotTime = (dayOffset, hour) => {
      const dt = new Date(now);
      dt.setDate(dt.getDate() + dayOffset);
      dt.setHours(hour, 0, 0, 0);
      return dt.toISOString();
    };

    const completedBookings = [];
    // 80 completed bookings spread over the past 165 days (1 slot per day, guaranteed no overlap)
    for (let i = 0; i < 80; i++) {
      const farmer = farmers[i % farmers.length];
      const fFields = fieldsByFarmer.get(farmer.id);
      const field = fFields[i % fFields.length];
      const eq = usableEq[i % usableEq.length];
      const op = activeOps[i % activeOps.length];
      const dayOffset = -(165 - i * 2); // -165 to -7 days
      const startAt = slotTime(dayOffset, 7);
      const endAt = slotTime(dayOffset, eq.billing_unit === 'day' ? 19 : 14);

      const bkRes = await c.query(
        `INSERT INTO bookings(farmer_id, field_id, equipment_id, operator_id, start_at, end_at, status, agreed_rate_paise, agreed_billing_unit, notes)
         VALUES($1, $2, $3, $4, $5, $6, 'completed', $7, $8, $9) RETURNING id`,
        [
          farmer.id,
          field.id,
          eq.id,
          op.id,
          startAt,
          endAt,
          eq.rate_paise,
          eq.billing_unit,
          `Scheduled ${eq.category} job for ${farmer.village}`,
        ]
      );
      completedBookings.push({
        id: bkRes.rows[0].id,
        farmer,
        field,
        eq,
        op,
        startAt,
        endAt,
        endTime: endAt,
      });
    }

    // 2 in_progress bookings (today, distinct equipment & distinct operators)
    for (let i = 0; i < 2; i++) {
      const farmer = farmers[(80 + i) % farmers.length];
      const field = fieldsByFarmer.get(farmer.id)[0];
      const eq = usableEq[i];
      const op = activeOps[i];
      await c.query(
        `INSERT INTO bookings(farmer_id, field_id, equipment_id, operator_id, start_at, end_at, status, agreed_rate_paise, agreed_billing_unit, actual_start_at, notes)
         VALUES($1, $2, $3, $4, $5, $6, 'in_progress', $7, $8, now() - interval '2 hours', 'Field work actively running')`,
        [farmer.id, field.id, eq.id, op.id, slotTime(0, 7), slotTime(0, 19), eq.rate_paise, eq.billing_unit]
      );
    }

    // 10 confirmed upcoming bookings (days +1..+10, distinct days)
    for (let i = 0; i < 10; i++) {
      const farmer = farmers[(82 + i) % farmers.length];
      const field = fieldsByFarmer.get(farmer.id)[0];
      const eq = usableEq[(i + 2) % usableEq.length];
      const op = activeOps[(i + 2) % activeOps.length];
      await c.query(
        `INSERT INTO bookings(farmer_id, field_id, equipment_id, operator_id, start_at, end_at, status, agreed_rate_paise, agreed_billing_unit, notes)
         VALUES($1, $2, $3, $4, $5, $6, 'confirmed', $7, $8, 'Confirmed slot')`,
        [farmer.id, field.id, eq.id, op.id, slotTime(i + 1, 8), slotTime(i + 1, 15), eq.rate_paise, eq.billing_unit]
      );
    }

    // 2 confirmed bookings on maintenance tractor (Sonalika, equipment[2]) needing reschedule
    const maintTractor = equipment[2];
    for (let i = 0; i < 2; i++) {
      const farmer = farmers[(92 + i) % farmers.length];
      const field = fieldsByFarmer.get(farmer.id)[0];
      const op = activeOps[(i + 7) % activeOps.length];
      await c.query(
        `INSERT INTO bookings(farmer_id, field_id, equipment_id, operator_id, start_at, end_at, status, agreed_rate_paise, agreed_billing_unit, needs_rescheduling, notes)
         VALUES($1, $2, $3, $4, $5, $6, 'confirmed', $7, $8, true, 'Affected by clutch plate breakdown')`,
        [farmer.id, field.id, maintTractor.id, op.id, slotTime(i + 1, 16), slotTime(i + 1, 20), maintTractor.rate_paise, maintTractor.billing_unit]
      );
    }

    // 8 requested + 5 cancelled bookings
    for (let i = 0; i < 8; i++) {
      const farmer = farmers[(94 + i) % farmers.length];
      const eq = usableEq[(i + 4) % usableEq.length];
      await c.query(
        `INSERT INTO bookings(farmer_id, equipment_id, start_at, end_at, status, group_name, notes)
         VALUES($1, $2, $3, $4, 'requested', $5, 'Phone enquiry')`,
        [farmer.id, eq.id, slotTime(i + 3, 9), slotTime(i + 3, 14), i % 2 === 0 ? `${farmer.village} Group` : null]
      );
    }
    for (let i = 0; i < 5; i++) {
      const farmer = farmers[(50 + i) % farmers.length];
      const eq = usableEq[i % usableEq.length];
      await c.query(
        `INSERT INTO bookings(farmer_id, equipment_id, start_at, end_at, status, notes)
         VALUES($1, $2, $3, $4, 'cancelled', 'Rescheduled by farmer')`,
        [farmer.id, eq.id, slotTime(-(20 + i), 9), slotTime(-(20 + i), 13)]
      );
    }

    // 8. Seed 80 Completed Jobs, Fuel Logs, Invoices & Payments
    const meterTrack = new Map();
    const methods = ['upi', 'cash', 'credit_adjustment'];

    for (let i = 0; i < completedBookings.length; i++) {
      const bk = completedBookings[i];
      const prevMeter = meterTrack.get(bk.eq.id) ?? 100;
      const runHrs = 4 + (i % 5) * 0.5;
      const downtime = i % 6 === 0 ? 0.5 : 0;
      const endMeter = Number((prevMeter + runHrs).toFixed(2));
      meterTrack.set(bk.eq.id, endMeter);

      const farmerConfirmed = i < 75; // leave last 5 unconfirmed to test verification UI
      const areaAcres = Number(bk.field.area_acres);

      const jobRes = await c.query(
        `INSERT INTO jobs(booking_id, start_meter, end_meter, area_acres, downtime_hours, farmer_confirmed, notes, completed_at)
         VALUES($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
        [
          bk.id,
          prevMeter,
          endMeter,
          areaAcres,
          downtime,
          farmerConfirmed,
          farmerConfirmed ? 'Work verified on field' : 'Awaiting farmer confirmation',
          bk.endTime,
        ]
      );
      const jobId = jobRes.rows[0].id;

      // Fuel log on every 2nd completed job (40 logs)
      if (i % 2 === 0) {
        const litres = Number((18 + (i % 7) * 6.5).toFixed(2));
        const costPaise = Math.round(litres * 9500);
        await c.query(
          `INSERT INTO fuel_logs(equipment_id, job_id, litres, cost_paise, rate_per_litre_paise, filled_at, notes)
           VALUES($1, $2, $3, $4, 9500, $5, $6)`,
          [bk.eq.id, jobId, litres, costPaise, bk.startAt, i % 4 === 0 ? 'Indore HP Pump' : 'Field diesel can']
        );
      }

      // Issue invoices for first 68 confirmed jobs (leave 7 verified unbilled jobs!)
      if (farmerConfirmed && i < 68) {
        const rate = Number(bk.eq.rate_paise);
        const units =
          bk.eq.billing_unit === 'hour'
            ? endMeter - prevMeter - downtime
            : bk.eq.billing_unit === 'acre'
            ? areaAcres
            : 1;
        const qtyThousandths = Math.round(units * 1000);
        const discountPaise = i % 10 === 0 ? 50000 : 0;
        const totalPaise = Math.max(0, Math.round((rate * qtyThousandths) / 1000) - discountPaise);

        const invRes = await c.query(
          `INSERT INTO invoices(booking_id, quantity_thousandths, rate_paise, discount_paise, total_paise, created_at)
           VALUES($1, $2, $3, $4, $5, $6) RETURNING id`,
          [bk.id, qtyThousandths, rate, discountPaise, totalPaise, bk.endTime]
        );
        const invId = invRes.rows[0].id;

        // Mix of paid (65%), partial (20%), unpaid (15%)
        const bucket = i % 20;
        if (bucket < 13 && totalPaise > 0) {
          await c.query(
            `INSERT INTO payments(invoice_id, amount_paise, method, reference, created_at)
             VALUES($1, $2, $3, $4, $5)`,
            [invId, totalPaise, methods[i % 3], `REF-${202600 + invId}`, bk.endTime]
          );
        } else if (bucket < 17 && totalPaise > 10000) {
          const part1 = Math.round(totalPaise * 0.5);
          await c.query(
            `INSERT INTO payments(invoice_id, amount_paise, method, reference, created_at)
             VALUES($1, $2, $3, $4, $5)`,
            [invId, part1, methods[(i + 1) % 3], `PART-${202600 + invId}`, bk.endTime]
          );
        }
      }
    }

    // 9. Seed 18 Maintenance Records + 15 Spare Part Usage logs
    const mntBreakdown = (
      await c.query(
        `INSERT INTO maintenance(equipment_id, kind, notes, mechanic, cost_paise, at_engine_hours, recorded_at)
         VALUES($1, 'breakdown', 'Clutch plate slipping under load; replacement ordered', 'Shankar Garage', 450000, 1085, now() - interval '1 day')
         RETURNING id`,
        [maintTractor.id]
      )
    ).rows[0];

    for (let i = 0; i < 17; i++) {
      const eq = usableEq[i % usableEq.length];
      const kind = i % 6 === 0 ? 'repair' : 'service';
      const cost = 180000 + (i % 5) * 65000;
      const mRes = await c.query(
        `INSERT INTO maintenance(equipment_id, kind, notes, mechanic, cost_paise, at_engine_hours, recorded_at)
         VALUES($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
        [
          eq.id,
          kind,
          kind === 'service' ? 'Scheduled oil, filter & greasing service' : 'Replaced worn belt & calibrated',
          i % 2 === 0 ? 'Indore Agri Workshop' : 'Raju Mechanic',
          cost,
          300 + i * 45,
          slotTime(-(150 - i * 8), 10),
        ]
      );

      if (i < 14) {
        await c.query(
          `INSERT INTO spare_part_usage(spare_part_id, equipment_id, maintenance_id, quantity_used, notes, used_at)
           VALUES($1, $2, $3, 1, 'Routine maintenance replacement', $4)`,
          [parts[i % parts.length].id, eq.id, mRes.rows[0].id, slotTime(-(150 - i * 8), 11)]
        );
      }
    }

    await c.query(
      `INSERT INTO spare_part_usage(spare_part_id, equipment_id, maintenance_id, quantity_used, notes)
       VALUES($1, $2, $3, 1, 'Used during clutch inspection')`,
      [parts[1].id, maintTractor.id, mntBreakdown.id]
    );
  });

  console.log(`Seeded ${FARMER_COUNT} farmers and full relational operational data for Dharti Agri Rentals.`);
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
