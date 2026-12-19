import test from 'node:test';
import assert from 'node:assert/strict';

const base = process.env.TEST_API_URL;

test('full AgriTech rental workflow & RBAC against dedicated test database', { skip: !base }, async () => {
  async function call(method, path, body, status = 200, token = null) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    const r = await fetch(base + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await r.text();
    const data = text ? JSON.parse(text) : null;
    assert.equal(r.status, status, `${method} ${path} expected ${status} got ${r.status}: ${text}`);
    return { data, headers: r.headers };
  }

  // 1. Health & auth protections
  const health = (await call('GET', '/health')).data;
  assert.equal(health.status, 'ok');
  await call('GET', '/api/farmers', undefined, 401);
  await call('POST', '/api/auth/login', { email: process.env.ADMIN_EMAIL, password: 'wrong' }, 401);

  const ownerLogin = (
    await call('POST', '/api/auth/login', { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD }, 201)
  ).data;
  const token = ownerLogin.token;
  assert.equal(ownerLogin.user.role, 'owner');
  const me = (await call('GET', '/api/auth/me', undefined, 200, token)).data;
  assert.equal(me.role, 'owner');
  await call('POST', '/api/auth/logout', undefined, 201, token);

  // 2. Farmers & Fields (validation, search, cross-farmer guard)
  await call('POST', '/api/farmers', {}, 400, token);
  const f = (await call('POST', '/api/farmers', { name: 'Ravi Test', phone: '9876543210', village: 'Sanwer', district: 'Indore' }, 201, token)).data;
  const f2 = (await call('POST', '/api/farmers', { name: 'Sohan Test', phone: '9876543211', village: 'Depalpur' }, 201, token)).data;
  const farmerSearch = await call('GET', '/api/farmers?search=Ravi', undefined, 200, token);
  assert.ok(farmerSearch.data.some((x) => x.id === f.id));
  assert.ok(Number(farmerSearch.headers.get('x-total-count')) >= 1);

  const fld = (await call('POST', '/api/fields', { farmer_id: f.id, name: 'North Plot', village: 'Sanwer', crop: 'Wheat', area_acres: 4.5 }, 201, token)).data;
  assert.equal(Number(fld.area_acres), 4.5);
  await call('PATCH', '/api/fields/' + fld.id, { crop: 'Soybean' }, 200, token);

  // 3. Equipment & Operators
  const e = (await call('POST', '/api/equipment', { name: 'Test Tractor A', category: 'tractor', billing_unit: 'hour', rate_paise: 100000, service_due_hours: 150 }, 201, token)).data;
  const e2 = (await call('POST', '/api/equipment', { name: 'Test Tractor B', category: 'tractor', billing_unit: 'hour', rate_paise: 120000 }, 201, token)).data;
  const eAcre = (await call('POST', '/api/equipment', { name: 'Test Harvester', category: 'combine_harvester', billing_unit: 'acre', rate_paise: 200000 }, 201, token)).data;
  const op = (await call('POST', '/api/operators', { name: 'Test Operator', phone: '9893000001' }, 201, token)).data;

  // Create staff & operator accounts to verify RBAC
  const staffUser = (await call('POST', '/api/users', { name: 'Staff Test', email: `staff-${Date.now()}@test.local`, password: 'StrongPassword123', role: 'staff' }, 201, token)).data;
  const staffToken = (await call('POST', '/api/auth/login', { email: staffUser.email, password: 'StrongPassword123' }, 201)).data.token;
  const opUser = (await call('POST', '/api/users', { name: 'Op Test', email: `op-${Date.now()}@test.local`, password: 'StrongPassword123', role: 'operator', operator_id: op.id }, 201, token)).data;
  const opToken = (await call('POST', '/api/auth/login', { email: opUser.email, password: 'StrongPassword123' }, 201)).data.token;

  // Staff cannot access analytics or manage equipment
  await call('GET', '/api/analytics/overview', undefined, 403, staffToken);
  await call('POST', '/api/equipment', { name: 'Forbidden', category: 'tractor', billing_unit: 'hour', rate_paise: 1000 }, 403, staffToken);
  // Operator cannot access farmers or invoices
  await call('GET', '/api/farmers', undefined, 403, opToken);
  await call('GET', '/api/invoices', undefined, 403, opToken);

  // 4. Booking conflicts (equipment AND operator), field ownership, agreed rate snapshot
  const start = new Date(Date.now() + 86400000).toISOString();
  const end = new Date(Date.now() + 93600000).toISOString();
  await call('POST', '/api/bookings', { farmer_id: f2.id, field_id: fld.id, equipment_id: e.id, start_at: start, end_at: end }, 400, token);

  const b = (await call('POST', '/api/bookings', { farmer_id: f.id, field_id: fld.id, equipment_id: e.id, operator_id: op.id, start_at: start, end_at: end }, 201, token)).data;
  const bOverlapEquip = (await call('POST', '/api/bookings', { farmer_id: f2.id, equipment_id: e.id, start_at: start, end_at: end }, 201, token)).data;
  const bOverlapOp = (await call('POST', '/api/bookings', { farmer_id: f2.id, equipment_id: e2.id, operator_id: op.id, start_at: start, end_at: end }, 201, token)).data;

  await call('PATCH', '/api/bookings/' + b.id, { status: 'confirmed' }, 200, token);
  // Equipment overlap blocked
  await call('PATCH', '/api/bookings/' + bOverlapEquip.id, { status: 'confirmed' }, 409, token);
  // Operator overlap blocked
  const opConflict = await call('PATCH', '/api/bookings/' + bOverlapOp.id, { status: 'confirmed' }, 409, token);
  assert.match(opConflict.data.error, /Operator/i);

  // Availability endpoints accurately report unavailable
  const eqAvail = (await call('GET', `/api/equipment/availability?equipment_id=${e.id}&start_at=${encodeURIComponent(start)}&end_at=${encodeURIComponent(end)}`, undefined, 200, token)).data;
  assert.equal(eqAvail.available, false);
  const opAvail = (await call('GET', `/api/operators/availability?operator_id=${op.id}&start_at=${encodeURIComponent(start)}&end_at=${encodeURIComponent(end)}`, undefined, 200, token)).data;
  assert.equal(opAvail.available, false);

  // Changing equipment rate must NOT change existing confirmed booking's agreed rate
  await call('PATCH', '/api/equipment/' + e.id, { rate_paise: 200000 }, 200, token);
  // Cannot change billing unit while confirmed booking exists
  await call('PATCH', '/api/equipment/' + e.id, { billing_unit: 'acre' }, 409, token);

  // 5. Maintenance breakdown, alert, repair & rescheduling
  await call('POST', '/api/maintenance', { equipment_id: e.id, kind: 'breakdown', notes: 'Hydraulic leak', mechanic: 'Test Mech', cost_paise: 150000 }, 201, token);
  const alerts = (await call('GET', '/api/alerts/maintenance', undefined, 200, token)).data;
  assert.ok(alerts.some((x) => x.id === b.id));
  await call('POST', '/api/maintenance', { equipment_id: e.id, kind: 'repair', notes: 'Hose replaced', mechanic: 'Test Mech', cost_paise: 50000 }, 201, token);
  const rescheduled = (await call('PATCH', '/api/bookings/' + b.id + '/reschedule', { start_at: start, end_at: end, equipment_id: e.id, operator_id: op.id }, 200, token)).data;
  assert.equal(rescheduled.needs_rescheduling, false);
  assert.equal(Number(rescheduled.agreed_rate_paise), 100000);

  // 6. In-progress -> effective_status rented -> job completion -> fuel validation
  await call('PATCH', '/api/bookings/' + b.id, { status: 'in_progress' }, 200, token);
  const eqList = (await call('GET', '/api/equipment', undefined, 200, token)).data;
  const activeEq = eqList.find((x) => x.id === e.id);
  assert.equal(activeEq.effective_status, 'rented');

  // Operator sees their own booking
  const opBookings = (await call('GET', '/api/bookings', undefined, 200, opToken)).data;
  assert.ok(opBookings.some((x) => x.id === b.id));

  // Invalid downtime rejected
  await call('POST', '/api/jobs/' + b.id + '/complete', { start_meter: 100, end_meter: 102, downtime_hours: 5 }, 400, token);
  // Operator can complete their assigned job
  const j = (await call('POST', '/api/jobs/' + b.id + '/complete', { start_meter: 100, end_meter: 102.5, downtime_hours: 0.5, area_acres: 3.0, farmer_confirmed: true }, 201, opToken)).data;

  // Fuel log rejects job belonging to another equipment
  await call('POST', '/api/fuel-logs', { equipment_id: e2.id, job_id: j.id, litres: 5, cost_paise: 47500 }, 400, token);
  // Valid fuel log succeeds
  await call('POST', '/api/fuel-logs', { equipment_id: e.id, job_id: j.id, litres: 10, cost_paise: 95000, notes: 'Diesel refill' }, 201, opToken);

  // 7. Invoices (agreed rate used, staff cannot apply discount, duplicate blocked)
  await call('POST', '/api/invoices', { booking_id: b.id, discount_paise: 10000 }, 403, staffToken);
  const inv = (await call('POST', '/api/invoices', { booking_id: b.id }, 201, token)).data;
  // (102.5 - 100 - 0.5) = 2.0 hours * agreed rate 100000 (NOT new rate 200000) = 200000
  assert.equal(Number(inv.total_paise), 200000);
  await call('POST', '/api/invoices', { booking_id: b.id }, 409, token);

  // Acre-based billing verification
  const start2 = new Date(Date.now() + 172800000).toISOString();
  const end2 = new Date(Date.now() + 180000000).toISOString();
  const bAcre = (await call('POST', '/api/bookings', { farmer_id: f.id, equipment_id: eAcre.id, start_at: start2, end_at: end2 }, 201, token)).data;
  await call('PATCH', '/api/bookings/' + bAcre.id, { status: 'confirmed' }, 200, token);
  await call('PATCH', '/api/bookings/' + bAcre.id, { status: 'in_progress' }, 200, token);
  await call('POST', '/api/jobs/' + bAcre.id + '/complete', { start_meter: 10, end_meter: 15, area_acres: 2.5, farmer_confirmed: true }, 201, token);
  const invAcre = (await call('POST', '/api/invoices', { booking_id: bAcre.id, discount_paise: 50000 }, 201, token)).data;
  // 2.5 acres * 200000 - 50000 = 450000
  assert.equal(Number(invAcre.total_paise), 450000);

  // 8. Payments & over-payment prevention
  await call('POST', '/api/payments', { invoice_id: inv.id, amount_paise: 100000, method: 'cash' }, 201, token);
  await call('POST', '/api/payments', { invoice_id: inv.id, amount_paise: 100001, method: 'upi' }, 409, token);
  const invDetail = (await call('GET', '/api/invoices/' + inv.id, undefined, 200, token)).data;
  assert.equal(invDetail.payment_status, 'partial');
  assert.equal(Number(invDetail.outstanding_paise), 100000);
  await call('POST', '/api/payments', { invoice_id: inv.id, amount_paise: 100000, method: 'upi', reference: 'UPI-FINAL' }, 201, token);
  const invPaid = (await call('GET', '/api/invoices/' + inv.id, undefined, 200, token)).data;
  assert.equal(invPaid.payment_status, 'paid');

  // 9. Small tool checkout, double-checkout blocked, return refund math
  const tool = (await call('POST', '/api/tools', { name: 'Test Sprayer', rate_paise: 30000 }, 201, token)).data;
  const dueAt = new Date(Date.now() + 86400000).toISOString();
  const rental = (await call('POST', '/api/tools/checkout', { tool_id: tool.id, farmer_id: f.id, due_at: dueAt, deposit_paise: 100000 }, 201, token)).data;
  await call('POST', '/api/tools/checkout', { tool_id: tool.id, farmer_id: f2.id, due_at: dueAt }, 409, token);
  const returned = (await call('POST', '/api/tools/return', { rental_id: rental.id, late_fee_paise: 15000, damage_fee_paise: 10000, condition_in: 'Minor scratch' }, 201, token)).data;
  assert.equal(Number(returned.refund_paise), 75000);

  // 10. Spare parts low-stock alert & atomic usage deduction
  const part = (await call('POST', '/api/spare-parts', { name: 'Test Filter ' + Date.now(), quantity: 3, reorder_level: 5, unit: 'pcs', unit_cost_paise: 50000 }, 201, token)).data;
  await call('POST', '/api/spare-parts/' + part.id + '/usage', { quantity_used: 4 }, 409, token);
  const used = (await call('POST', '/api/spare-parts/' + part.id + '/usage', { quantity_used: 2, equipment_id: e.id, notes: 'Service' }, 201, token)).data;
  assert.equal(used.remaining_quantity, 1);

  // 11. Historical delete protection
  await call('DELETE', '/api/farmers/' + f.id, undefined, 409, token);

  // 12. Analytics overview contains real database aggregates
  const overview = (await call('GET', '/api/analytics/overview', undefined, 200, token)).data;
  assert.ok(overview.farmer_count >= 2);
  assert.ok(overview.equipment_count >= 3);
  assert.ok(overview.completed_job_count >= 2);
  assert.ok(Number(overview.fuel_expense_paise) >= 95000);
  assert.ok(overview.low_stock_alert_count >= 1);
  assert.ok(Array.isArray(overview.monthly_revenue));
  assert.ok(Array.isArray(overview.equipment_utilization));
});
