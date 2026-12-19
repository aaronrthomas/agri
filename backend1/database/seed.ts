import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import { Pool } from 'pg';
import { Pool as NeonPool, neonConfig } from '@neondatabase/serverless';
import ws from 'ws';

dotenv.config();

function createPool(connectionString: string): Pool {
  if (connectionString.includes('.neon.tech')) {
    neonConfig.webSocketConstructor = ws;
    return new NeonPool({ connectionString }) as unknown as Pool;
  }
  return new Pool({ connectionString });
}

async function seed() {
  const connectionString = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL environment variable is required');
  }

  const pool = createPool(connectionString);
  const client = await pool.connect();

  try {
    console.log('Seeding local PostgreSQL database...');
    await client.query('BEGIN');

    // 1. Roles
    const rolesData = [
      {
        name: 'ADMIN',
        description: 'Full access to all modules, analytics, reports, users, and configuration',
        permissions: ['*'],
      },
      {
        name: 'MANAGER',
        description: 'Manage farmers, bookings, allocations, equipment, operators, bills, and payments',
        permissions: [
          'farmers:manage', 'fields:manage', 'bookings:manage', 'scheduling:manage',
          'equipment:manage', 'operators:manage', 'jobs:view', 'tool_rentals:manage',
          'maintenance:manage', 'inventory:manage', 'invoices:manage', 'payments:record',
          'notifications:manage', 'dashboard:view',
        ],
      },
      {
        name: 'OPERATOR',
        description: 'View assigned jobs, start/complete jobs, meter readings, photos, and fuel records',
        permissions: ['jobs:assigned', 'jobs:execute', 'fuel:record', 'notifications:view'],
      },
      {
        name: 'ACCOUNTANT',
        description: 'Manage invoices, payments, farmer dues, ledgers, and financial reports',
        permissions: [
          'invoices:manage', 'payments:manage', 'farmers:view', 'reports:financial',
          'dashboard:view', 'subsidies:manage', 'notifications:manage',
        ],
      },
    ];

    const roleMap = new Map<string, string>();
    for (const r of rolesData) {
      const res = await client.query<{ id: string }>(
        `INSERT INTO roles (name, description, permissions)
         VALUES ($1, $2, $3::jsonb)
         ON CONFLICT (name) DO UPDATE SET description = EXCLUDED.description, permissions = EXCLUDED.permissions, updated_at = NOW()
         RETURNING id`,
        [r.name, r.description, JSON.stringify(r.permissions)],
      );
      roleMap.set(r.name, res.rows[0].id);
    }

    // 2. Default Users
    const saltRounds = Number(process.env.BCRYPT_SALT_ROUNDS || 12);
    const seedPassword = process.env.SEED_DEFAULT_PASSWORD || 'Agri@12345';
    const passwordHash = await bcrypt.hash(seedPassword, saltRounds);

    const usersData = [
      { username: 'admin', fullName: 'Rajesh Sharma (Owner)', email: 'admin@agrirental.local', mobile: '9800000001', role: 'ADMIN', lang: 'EN' },
      { username: 'manager', fullName: 'Suresh Verma (Manager)', email: 'manager@agrirental.local', mobile: '9800000002', role: 'MANAGER', lang: 'HI' },
      { username: 'operator1', fullName: 'Ramesh Yadav (Operator)', email: 'operator1@agrirental.local', mobile: '9800000003', role: 'OPERATOR', lang: 'HI' },
      { username: 'accountant', fullName: 'Anita Joshi (Accountant)', email: 'accountant@agrirental.local', mobile: '9800000004', role: 'ACCOUNTANT', lang: 'EN' },
    ];

    const userMap = new Map<string, string>();
    for (const u of usersData) {
      const res = await client.query<{ id: string }>(
        `INSERT INTO users (role_id, full_name, username, email, mobile_number, password_hash, language)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (username) DO UPDATE SET full_name = EXCLUDED.full_name, role_id = EXCLUDED.role_id, updated_at = NOW()
         RETURNING id`,
        [roleMap.get(u.role), u.fullName, u.username, u.email, u.mobile, passwordHash, u.lang],
      );
      userMap.set(u.username, res.rows[0].id);
    }

    // 3. Configurable System Settings
    const settings: Array<[string, string, string, string, string]> = [
      ['organization.name', 'Kisan Seva Agri Equipment Rental Center', 'STRING', 'ORG', 'Organization display name on invoices and receipts'],
      ['organization.address', 'Main Mandi Road, Sehore, Madhya Pradesh 466001', 'STRING', 'ORG', 'Organization office address'],
      ['organization.phone', '9800000001', 'STRING', 'ORG', 'Contact phone number'],
      ['small_tool.default_deposit_amount', '1000', 'NUMBER', 'TOOL_RENTAL', 'Default refundable security deposit for small tools (INR)'],
      ['small_tool.default_late_fee_per_day', '100', 'NUMBER', 'TOOL_RENTAL', 'Default daily late return penalty for small tools (INR)'],
      ['billing.default_tax_applicable', 'false', 'BOOLEAN', 'BILLING', 'GST disabled by default for eligible agricultural machinery rentals; verify before production'],
      ['billing.default_tax_rate_percent', '0', 'NUMBER', 'BILLING', 'Default tax rate percentage when tax is enabled'],
      ['billing.invoice_due_days', '15', 'NUMBER', 'BILLING', 'Default number of days before an invoice becomes overdue'],
      ['booking.priority_base_score', '50', 'NUMBER', 'BOOKING', 'Base score for fair booking priority algorithm'],
      ['booking.priority_waiting_points_per_day', '2', 'NUMBER', 'BOOKING', 'Priority boost per day of booking wait time'],
      ['booking.priority_small_farmer_bonus', '10', 'NUMBER', 'BOOKING', 'Fairness bonus for small landholders (<= 3 acres)'],
      ['maintenance.default_service_interval_hours', '250', 'NUMBER', 'MAINTENANCE', 'Fallback engine hour interval for preventive service alerts'],
      ['maintenance.service_due_warning_hours', '25', 'NUMBER', 'MAINTENANCE', 'Alert managers when remaining hours until service drop below this threshold'],
      ['subsidy.harvester_default_percent', '40', 'NUMBER', 'SUBSIDY', 'Default subsidy percentage for eligible combine harvester claims'],
      ['scheduling.default_travel_buffer_mins', '20', 'NUMBER', 'SCHEDULING', 'Fallback inter-village travel buffer in minutes'],
    ];
    for (const [key, value, valueType, category, description] of settings) {
      await client.query(
        `INSERT INTO system_settings (key, value, value_type, category, description)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (key) DO NOTHING`,
        [key, value, valueType, category, description],
      );
    }

    // 4. Villages (distinct district/village bigha-to-acre factors)
    const villagesData: Array<[string, string, string, string, number, number]> = [
      ['Sehore Kalan', 'Sehore', 'Madhya Pradesh', '466001', 0.4, 15],
      ['Ashta', 'Sehore', 'Madhya Pradesh', '466116', 0.4, 35],
      ['Ichhawar', 'Sehore', 'Madhya Pradesh', '466115', 0.625, 30],
      ['Nasrullaganj', 'Sehore', 'Madhya Pradesh', '466331', 0.33058, 50],
      ['Shyampur', 'Bhopal', 'Madhya Pradesh', '462001', 0.625, 40],
    ];
    const villageMap = new Map<string, string>();
    for (const [name, district, state, pin, factor, travel] of villagesData) {
      const res = await client.query<{ id: string }>(
        `INSERT INTO villages (name, district, state, pin_code, bigha_to_acre_factor, default_travel_mins)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (name, district, state) DO UPDATE SET updated_at = NOW()
         RETURNING id`,
        [name, district, state, pin, factor, travel],
      );
      villageMap.set(name, res.rows[0].id);
    }

    // Inter-village travel times
    const travelPairs: Array<[string, string, number, number]> = [
      ['Sehore Kalan', 'Ashta', 45, 32],
      ['Sehore Kalan', 'Ichhawar', 35, 22],
      ['Sehore Kalan', 'Nasrullaganj', 60, 48],
      ['Sehore Kalan', 'Shyampur', 40, 30],
      ['Ashta', 'Ichhawar', 50, 36],
      ['Ichhawar', 'Nasrullaganj', 40, 28],
      ['Ashta', 'Shyampur', 70, 58],
    ];
    for (const [from, to, mins, km] of travelPairs) {
      const fId = villageMap.get(from)!;
      const tId = villageMap.get(to)!;
      await client.query(
        `INSERT INTO village_travel_times (from_village_id, to_village_id, estimated_minutes, distance_km)
         VALUES ($1, $2, $3, $4), ($2, $1, $3, $4)
         ON CONFLICT (from_village_id, to_village_id) DO UPDATE SET estimated_minutes = EXCLUDED.estimated_minutes, distance_km = EXCLUDED.distance_km`,
        [fId, tId, mins, km],
      );
    }

    // 5. Farmer Groups
    const coopRes = await client.query<{ id: string }>(
      `INSERT INTO farmer_groups (code, name, description, contact_person, contact_mobile, priority_weight)
       VALUES ('FPO-SEHORE', 'Sehore Kisan Cooperative Society', 'Registered FPO cooperative receiving negotiated group rental rates', 'Hariprasad Patel', '9826000010', 10)
       ON CONFLICT (code) DO UPDATE SET updated_at = NOW()
       RETURNING id`,
    );
    const coopId = coopRes.rows[0].id;

    await client.query(
      `INSERT INTO farmer_groups (code, name, description, contact_person, contact_mobile, priority_weight)
       VALUES ('SHG-MAHILA', 'Mahila Krishi Vikas Group', 'Women farmers self-help cooperative', 'Sunita Devi', '9826000011', 12)
       ON CONFLICT (code) DO NOTHING`,
    );

    // 6. Equipment Categories
    const categoriesData: Array<[string, string, string, boolean, boolean, number | null]> = [
      ['TRACTOR', 'Tractor', 'Agricultural tractors with rotavator/implements', false, true, 250],
      ['SEED_DRILL', 'Seed Drill', 'Tractor-mounted seed drills for sowing', false, false, 200],
      ['COMBINE_HARVESTER', 'Combine Harvester', 'Multi-crop combine harvesters', false, true, 200],
      ['STRAW_REAPER', 'Straw Reaper', 'Straw reaper machines for post-harvest bhusa', false, true, 150],
      ['BATTERY_SPRAYER', 'Battery Sprayer', 'Portable battery-operated agricultural sprayers', true, false, null],
      ['WATER_PUMP', 'Water Pump', 'Portable irrigation water pumps', true, false, 150],
      ['SMALL_TOOL', 'Other Small Tools', 'Portable agricultural hand and power tools', true, false, null],
    ];
    const catMap = new Map<string, string>();
    for (const [code, name, desc, isSmall, reqMeter, interval] of categoriesData) {
      const res = await client.query<{ id: string }>(
        `INSERT INTO equipment_categories (code, name, description, is_small_tool, requires_hour_meter, default_service_interval_hrs)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (code) DO UPDATE SET updated_at = NOW()
         RETURNING id`,
        [code, name, desc, isSmall, reqMeter, interval],
      );
      catMap.set(code, res.rows[0].id);
    }

    // 7. Rental Services & Rate Cards
    const servicesData: Array<[string, string, string, string, number, number, number]> = [
      ['TRACTOR_ROTAVATOR', 'Tractor + Rotavator', 'TRACTOR', 'HOUR', 1000, 900, 0],
      ['SEED_DRILL', 'Seed Drill', 'SEED_DRILL', 'ACRE', 900, 820, 0],
      ['COMBINE_HARVESTER', 'Combine Harvester', 'COMBINE_HARVESTER', 'ACRE', 2000, 1850, 0],
      ['STRAW_REAPER', 'Straw Reaper', 'STRAW_REAPER', 'ACRE', 1200, 1100, 0],
      ['SMALL_TOOLS', 'Small Tools', 'BATTERY_SPRAYER', 'DAY', 300, 250, 1000],
    ];
    for (const [code, name, catCode, unit, defaultRate, groupRate, deposit] of servicesData) {
      const sRes = await client.query<{ id: string }>(
        `INSERT INTO rental_services (code, name, equipment_category_id, billing_unit, tax_applicable, tax_rate_percent)
         VALUES ($1, $2, $3, $4, false, 0)
         ON CONFLICT (code) DO UPDATE SET updated_at = NOW()
         RETURNING id`,
        [code, name, catMap.get(catCode), unit],
      );
      const serviceId = sRes.rows[0].id;

      const defExists = await client.query(
        'SELECT 1 FROM rate_cards WHERE rental_service_id = $1 AND farmer_group_id IS NULL AND is_active = true',
        [serviceId],
      );
      if (!defExists.rowCount) {
        await client.query(
          `INSERT INTO rate_cards (rental_service_id, farmer_group_id, billing_unit, rate_amount, deposit_amount, notes)
           VALUES ($1, NULL, $2, $3, $4, 'Standard default rate')`,
          [serviceId, unit, defaultRate, deposit],
        );
      }

      const grpExists = await client.query(
        'SELECT 1 FROM rate_cards WHERE rental_service_id = $1 AND farmer_group_id = $2 AND is_active = true',
        [serviceId, coopId],
      );
      if (!grpExists.rowCount) {
        await client.query(
          `INSERT INTO rate_cards (rental_service_id, farmer_group_id, billing_unit, rate_amount, deposit_amount, notes)
           VALUES ($1, $2, $3, $4, $5, 'Negotiated cooperative rate for Sehore Kisan Cooperative Society')`,
          [serviceId, coopId, unit, groupRate, deposit],
        );
      }
    }

    // 8. Exact Initial Equipment Inventory
    const sehoreId = villageMap.get('Sehore Kalan')!;
    const equipmentList: Array<{
      code: string; name: string; cat: string; reg?: string; serial: string;
      brand: string; model: string; cost: number; hours: number; interval?: number; deposit?: number;
    }> = [
      ...Array.from({ length: 8 }, (_, i) => ({
        code: `TR-00${i + 1}`,
        name: `Tractor #${i + 1} (${i < 4 ? 'Mahindra 575 DI' : 'Swaraj 744 FE'})`,
        cat: 'TRACTOR',
        reg: `MP-37-AA-100${i + 1}`,
        serial: `TRC-SN-2024-00${i + 1}`,
        brand: i < 4 ? 'Mahindra' : 'Swaraj',
        model: i < 4 ? '575 DI' : '744 FE',
        cost: i < 4 ? 750000 : 720000,
        hours: 120 + i * 35,
        interval: 250,
      })),
      ...Array.from({ length: 5 }, (_, i) => ({
        code: `SD-00${i + 1}`,
        name: `Seed Drill #${i + 1} (Zero-Till 9 Tyne)`,
        cat: 'SEED_DRILL',
        serial: `SDL-SN-2024-00${i + 1}`,
        brand: 'Shaktiman',
        model: 'ZT-9',
        cost: 85000,
        hours: 0,
        interval: 200,
      })),
      { code: 'CH-001', name: 'Combine Harvester #1 (Preet 987)', cat: 'COMBINE_HARVESTER', reg: 'MP-37-CH-2001', serial: 'CMB-SN-2023-001', brand: 'Preet', model: '987', cost: 2200000, hours: 410, interval: 200 },
      { code: 'CH-002', name: 'Combine Harvester #2 (Kartar 4000 - New Subsidized)', cat: 'COMBINE_HARVESTER', reg: 'MP-37-CH-2002', serial: 'CMB-SN-2026-002', brand: 'Kartar', model: '4000', cost: 2500000, hours: 35, interval: 200 },
      { code: 'SR-001', name: 'Straw Reaper #1 (Vishwakarma)', cat: 'STRAW_REAPER', serial: 'SRP-SN-2024-001', brand: 'Vishwakarma', model: 'SR-57', cost: 320000, hours: 90, interval: 150 },
      { code: 'SR-002', name: 'Straw Reaper #2 (Dasmesh)', cat: 'STRAW_REAPER', serial: 'SRP-SN-2024-002', brand: 'Dasmesh', model: 'D-912', cost: 335000, hours: 75, interval: 150 },
      ...Array.from({ length: 5 }, (_, i) => ({
        code: `BS-00${i + 1}`,
        name: `Battery Sprayer #${i + 1} (16L Lithium)`,
        cat: 'BATTERY_SPRAYER',
        serial: `BSP-SN-2025-00${i + 1}`,
        brand: 'Neptune',
        model: 'BS-16L',
        cost: 4200,
        hours: 0,
        deposit: 1000,
      })),
      ...Array.from({ length: 4 }, (_, i) => ({
        code: `WP-00${i + 1}`,
        name: `Water Pump #${i + 1} (5HP Portable)`,
        cat: 'WATER_PUMP',
        serial: `WPM-SN-2025-00${i + 1}`,
        brand: 'Honda',
        model: 'WB30X',
        cost: 18500,
        hours: 40 + i * 10,
        interval: 150,
        deposit: 1000,
      })),
      ...['Brush Cutter #1', 'Power Weeder #1', 'Chaff Cutter #1', 'Knapsack Manual Sprayer #1'].map((name, i) => ({
        code: `ST-00${i + 1}`,
        name,
        cat: 'SMALL_TOOL',
        serial: `SMT-SN-2025-00${i + 1}`,
        brand: 'KisanKraft',
        model: `KK-${100 + i}`,
        cost: 12000 + i * 2500,
        hours: 0,
        deposit: 1000,
      })),
    ];

    const eqMap = new Map<string, string>();
    for (const eq of equipmentList) {
      const res = await client.query<{ id: string }>(
        `INSERT INTO equipment (
           equipment_code, name, category_id, registration_number, serial_number, brand, model_name,
           purchase_date, purchase_cost, condition, status, current_location, current_village_id,
           hour_meter_reading, service_interval_hrs, last_service_hours, next_service_due_hours, default_deposit_amt
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,'2025-04-01',$8,'GOOD','AVAILABLE','Sehore Kalan Main Yard',$9,$10,$11,$12,$13,$14)
         ON CONFLICT (equipment_code) DO UPDATE SET updated_at = NOW()
         RETURNING id`,
        [
          eq.code, eq.name, catMap.get(eq.cat), eq.reg ?? null, eq.serial, eq.brand, eq.model,
          eq.cost, sehoreId, eq.hours, eq.interval ?? null,
          eq.hours > 0 ? Math.max(0, eq.hours - 50) : 0,
          eq.interval ? eq.hours + eq.interval - 50 : null,
          eq.deposit ?? null,
        ],
      );
      eqMap.set(eq.code, res.rows[0].id);
    }

    // 9. Operators
    const operators: Array<[string, string | null, string, string, string, number, number, number, string, string]> = [
      ['OP-001', userMap.get('operator1')!, 'Ramesh Yadav', '9800000003', 'HOURLY', 0, 120, 0, eqMap.get('TR-001')!, 'MP37-2021-00981'],
      ['OP-002', null, 'Mahesh Patidar', '9800000011', 'MONTHLY_SALARY', 18000, 0, 0, eqMap.get('CH-001')!, 'MP37-2020-00412'],
      ['OP-003', null, 'Dinesh Rajput', '9800000012', 'DAILY', 0, 0, 650, eqMap.get('TR-002')!, 'MP37-2022-00775'],
      ['OP-004', null, 'Govind Meena', '9800000013', 'HOURLY', 0, 150, 0, eqMap.get('CH-002')!, 'MP37-2019-00154'],
    ];
    for (const [code, userId, name, mobile, wageType, base, hourly, daily, eqId, lic] of operators) {
      await client.query(
        `INSERT INTO operators (operator_code, user_id, full_name, mobile_number, wage_type, base_salary, hourly_wage, daily_wage, default_equipment_id, license_number)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         ON CONFLICT (operator_code) DO NOTHING`,
        [code, userId, name, mobile, wageType, base, hourly, daily, eqId, lic],
      );
    }

    // 10. Spare Parts
    const spareParts: Array<[string, string, string, string, number, number, number, string]> = [
      ['SP-OIL-15W40', 'Engine Oil 15W-40', 'Lubricants', 'LTR', 80, 20, 340, 'Sehore Agro Spares'],
      ['SP-FLT-FUEL', 'Diesel Fuel Filter', 'Filters', 'PCS', 12, 4, 280, 'Sehore Agro Spares'],
      ['SP-FLT-AIR', 'Air Filter Element', 'Filters', 'PCS', 6, 3, 650, 'Bharat Machinery House'],
      ['SP-BLD-ROT', 'Rotavator L-Blade', 'Blades', 'PCS', 45, 15, 195, 'Shaktiman Dealer'],
      ['SP-BLT-CH', 'Harvester V-Belt B82', 'Belts', 'PCS', 3, 3, 920, 'Kartar Spares Indore'],
    ];
    for (const [code, name, cat, unit, stock, min, cost, supplier] of spareParts) {
      await client.query(
        `INSERT INTO spare_parts (part_code, name, category, unit, current_stock, min_stock_level, unit_cost, supplier_name)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (part_code) DO NOTHING`,
        [code, name, cat, unit, stock, min, cost, supplier],
      );
    }

    // 11. Sample Farmers & Fields
    const f1 = await client.query<{ id: string }>(
      `INSERT INTO farmers (farmer_code, full_name, mobile_number, village_id, address, farmer_group_id, preferred_language)
       VALUES ('FRM-2026-0001', 'Ramlal Patel', '9826111001', $1, 'Near Hanuman Mandir, Sehore Kalan', $2, 'HI')
       ON CONFLICT (farmer_code) DO UPDATE SET updated_at = NOW()
       RETURNING id`,
      [sehoreId, coopId],
    );
    const f2 = await client.query<{ id: string }>(
      `INSERT INTO farmers (farmer_code, full_name, mobile_number, village_id, address, preferred_language)
       VALUES ('FRM-2026-0002', 'Vikram Singh Chouhan', '9826111002', $1, 'Ward 4, Ichhawar', 'HI')
       ON CONFLICT (farmer_code) DO UPDATE SET updated_at = NOW()
       RETURNING id`,
      [villageMap.get('Ichhawar')],
    );

    await client.query(
      `INSERT INTO fields (field_code, farmer_id, village_id, name, area_acres, original_input_value, original_input_unit, conversion_factor_used, crop_type)
       VALUES ('FLD-2026-0001', $1, $2, 'Nadi Wala Khet', 4.0, 10.0, 'BIGHA', 0.40000, 'SOYBEAN')
       ON CONFLICT (field_code) DO NOTHING`,
      [f1.rows[0].id, sehoreId],
    );
    await client.query(
      `INSERT INTO fields (field_code, farmer_id, village_id, name, area_acres, original_input_value, original_input_unit, conversion_factor_used, crop_type)
       VALUES ('FLD-2026-0002', $1, $2, 'Road Side Plot', 5.0, 8.0, 'BIGHA', 0.62500, 'WHEAT')
       ON CONFLICT (field_code) DO NOTHING`,
      [f2.rows[0].id, villageMap.get('Ichhawar')],
    );

    // 12. Sample 40% Subsidy Claim for New Combine Harvester (CH-002)
    await client.query(
      `INSERT INTO subsidy_claims (
         claim_code, equipment_id, scheme_name, eligibility_basis, purchase_cost, subsidy_percent,
         claim_amount, amount_received, pending_amount, application_ref, application_date, status, remarks, created_by_id
       ) VALUES (
         'SUB-2026-0001', $1, 'SMAM Custom Hiring Center Subsidy (40%)',
         'Registered rural agri-service provider eligible for 40% capital subsidy on new multi-crop combine harvester',
         2500000, 40, 1000000, 400000, 600000, 'MP-AGRI-CHC-2026-8812', '2026-05-10', 'PARTIALLY_RECEIVED',
         'First installment received; balance pending physical verification', $2
       )
       ON CONFLICT (claim_code) DO NOTHING`,
      [eqMap.get('CH-002'), userMap.get('admin')],
    );

    await client.query('COMMIT');
    console.log('Seed completed successfully.');
    console.log(`Initial login accounts (password: ${seedPassword}): admin / manager / operator1 / accountant`);
    console.log('Please rotate default passwords before production deployment.');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Seed failed:', err);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

seed();
