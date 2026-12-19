export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'
).replace(/\/+$/, '');

const TOKEN_KEY = 'agritech_jwt_token';

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (typeof window === 'undefined') return;
  if (token) {
    window.localStorage.setItem(TOKEN_KEY, token);
  } else {
    window.localStorage.removeItem(TOKEN_KEY);
  }
}

export class ApiError extends Error {
  status: number;
  details?: unknown;
  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

type Row = Record<string, unknown>;

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  auth?: boolean;
}

interface Backend1Envelope<T> {
  success?: boolean;
  message?: string;
  data?: T;
  meta?: { total?: number; page?: number; limit?: number; totalPages?: number };
  error?: string;
  errors?: unknown;
}

// Role mapping from backend1 (UPPERCASE) to frontend UI roles
export function mapRole(role?: string): 'owner' | 'manager' | 'staff' | 'operator' {
  switch ((role || '').toUpperCase()) {
    case 'ADMIN':
    case 'OWNER':
      return 'owner';
    case 'MANAGER':
      return 'manager';
    case 'ACCOUNTANT':
    case 'STAFF':
      return 'staff';
    case 'OPERATOR':
      return 'operator';
    default:
      return 'staff';
  }
}

// Frontend UI role -> backend1 role
const BACKEND_ROLES: Record<string, string> = {
  owner: 'ADMIN',
  manager: 'MANAGER',
  staff: 'ACCOUNTANT',
  operator: 'OPERATOR',
};

function rupeesToPaise(val: unknown): string {
  const n = Number(val ?? 0);
  if (!Number.isFinite(n)) return '0';
  return String(Math.round(n * 100));
}

function mapUser(u: Row) {
  return {
    id: String(u.id ?? ''),
    name: String(u.fullName ?? u.name ?? u.username ?? 'User'),
    email: String(u.email ?? u.username ?? ''),
    username: String(u.username ?? ''),
    role: mapRole(String(u.role ?? u.roleName ?? 'staff')),
    active: u.isActive !== undefined ? Boolean(u.isActive) : true,
    operator_id: (u.operatorId as string | null) ?? null,
    created_at: u.createdAt ? String(u.createdAt) : undefined,
  };
}

function mapFarmer(f: Row) {
  const village = (f.village || {}) as Row;
  const outstanding = Number(f.outstandingBalance ?? f.outstanding_balance ?? 0);
  return {
    id: String(f.id ?? ''),
    name: String(f.fullName ?? f.name ?? ''),
    phone: String(f.mobileNumber ?? f.phone ?? ''),
    village: String(village.name ?? f.villageName ?? f.village ?? '—'),
    district: (village.district as string | null) ?? (f.district as string | null) ?? null,
    notes: (f.notes as string | null) ?? null,
    created_at: String(f.registrationDate ?? f.createdAt ?? new Date().toISOString()),
    field_count: Number(f.fieldsCount ?? f.field_count ?? 0),
    booking_count: Number(f.bookingsCount ?? f.booking_count ?? 0),
    total_billed_paise: rupeesToPaise(f.totalBilled ?? 0),
    total_paid_paise: rupeesToPaise(f.totalPaid ?? 0),
    outstanding_paise: rupeesToPaise(outstanding),
  };
}

function mapField(fld: Row) {
  const farmer = (fld.farmer || {}) as Row;
  const village = (fld.village || {}) as Row;
  return {
    id: String(fld.id ?? ''),
    farmer_id: String(fld.farmerId ?? farmer.id ?? ''),
    farmer_name: String(farmer.fullName ?? fld.farmerName ?? '—'),
    farmer_phone: String(farmer.mobileNumber ?? ''),
    name: String(fld.name ?? 'Field'),
    village: String(village.name ?? fld.villageName ?? '—'),
    crop: (fld.cropType as string | null) ?? (fld.crop as string | null) ?? null,
    area_acres: String(fld.areaAcres ?? fld.area_acres ?? 0),
    created_at: String(fld.createdAt ?? new Date().toISOString()),
  };
}

function mapEquipmentStatus(status: unknown): 'available' | 'maintenance' | 'retired' {
  switch (String(status ?? '').toUpperCase()) {
    case 'UNDER_MAINTENANCE':
    case 'MAINTENANCE':
      return 'maintenance';
    case 'OUT_OF_SERVICE':
    case 'RETIRED':
      return 'retired';
    default:
      return 'available';
  }
}

function mapEquipment(e: Row) {
  const category = (e.category || {}) as Row;
  const rawStatus = String(e.status ?? '').toUpperCase();
  const baseStatus = mapEquipmentStatus(rawStatus);
  const effectiveStatus = rawStatus === 'IN_USE' || rawStatus === 'RESERVED' ? 'rented' : baseStatus;
  return {
    id: String(e.id ?? ''),
    name: String(e.name ?? ''),
    category: String(category.name ?? e.category ?? 'Equipment'),
    registration_number: (e.registrationNumber as string | null) ?? (e.equipmentCode as string | null) ?? null,
    status: baseStatus,
    effective_status: effectiveStatus,
    billing_unit: 'hour' as const,
    rate_paise: rupeesToPaise(e.rate ?? 1000),
    service_due_hours:
      e.nextServiceDueHours !== null && e.nextServiceDueHours !== undefined
        ? String(e.nextServiceDueHours)
        : null,
    engine_hours: String(e.hourMeterReading ?? 0),
    service_overdue: e.serviceStatus === 'OVERDUE',
    completed_jobs: 0,
    total_fuel_cost_paise: '0',
    total_fuel_litres: '0',
    created_at: String(e.createdAt ?? new Date().toISOString()),
  };
}

function mapTool(tool: Row, dailyRate: unknown, rental?: Row) {
  const farmer = (rental?.farmer || {}) as Row;
  return {
    id: String(tool.id ?? ''),
    name: String(tool.name ?? ''),
    description: (tool.notes as string | null) ?? null,
    available: !rental && tool.status === 'AVAILABLE',
    rate_paise: rupeesToPaise(rental?.daily_rate ?? dailyRate),
    late_fee_per_day_paise: rupeesToPaise(rental?.late_fee_per_day),
    active_rental_id: rental ? String(rental.id) : null,
    borrower_name: (farmer.fullName as string | undefined) ?? null,
    borrower_phone: (farmer.mobileNumber as string | undefined) ?? null,
    checkout_at: rental ? String(rental.issue_date) : null,
    due_at: rental ? String(rental.expected_return_date) : null,
    active_deposit_paise: rental ? rupeesToPaise(rental.deposit_amount) : null,
    is_overdue: rental ? new Date(String(rental.expected_return_date)) < new Date() : false,
  };
}

function mapToolRental(r: Row) {
  const tool = (r.equipment || {}) as Row;
  const farmer = (r.farmer || {}) as Row;
  const lateMs = r.actual_return_date ? 0 : Date.now() - new Date(String(r.expected_return_date)).getTime();
  return {
    id: String(r.id ?? ''),
    tool_id: String(r.equipment_id ?? ''),
    tool_name: String(tool.name ?? ''),
    farmer_id: String(r.farmer_id ?? ''),
    farmer_name: String(farmer.fullName ?? ''),
    farmer_phone: String(farmer.mobileNumber ?? ''),
    farmer_village: String(farmer.villageName ?? ''),
    checkout_at: String(r.issue_date),
    due_at: String(r.expected_return_date),
    returned_at: (r.actual_return_date as string | null) ?? null,
    condition_out: (r.checkout_remarks as string | null) ?? null,
    condition_in: (r.return_remarks as string | null) ?? null,
    deposit_paise: rupeesToPaise(r.deposit_amount),
    late_fee_paise: rupeesToPaise(r.late_fee_amount),
    damage_fee_paise: rupeesToPaise(r.damage_charge),
    refund_paise: rupeesToPaise(r.refundable_balance),
    is_overdue: lateMs > 0,
    days_overdue: Math.max(0, Math.ceil(lateMs / 86400000)),
  };
}

function mapSparePart(p: Row) {
  return {
    id: String(p.id ?? ''),
    name: String(p.name ?? ''),
    quantity: Number(p.current_stock ?? 0),
    reorder_level: Number(p.min_stock_level ?? 0),
    category: (p.category as string | null) ?? null,
    unit: String(p.unit ?? 'PCS'),
    unit_cost_paise: rupeesToPaise(p.unit_cost),
    is_low_stock: Boolean(p.isLowStock),
  };
}

function mapOperator(o: Row) {
  return {
    id: String(o.id ?? ''),
    name: String(o.fullName ?? o.name ?? ''),
    phone: (o.mobileNumber as string | null) ?? null,
    active: o.employmentStatus ? String(o.employmentStatus).toUpperCase() === 'ACTIVE' : true,
    user_id: (o.userId as string | null) ?? null,
    linked_user_email: null,
    active_bookings_count: Number(o.activeBookingsCount ?? 0),
    completed_jobs_count: Number(o.completedJobsCount ?? 0),
  };
}

function mapBookingStatus(status: unknown): 'requested' | 'confirmed' | 'in_progress' | 'completed' | 'cancelled' {
  switch (String(status ?? '').toUpperCase()) {
    case 'CONFIRMED':
    case 'SCHEDULED':
      return 'confirmed';
    case 'IN_PROGRESS':
      return 'in_progress';
    case 'COMPLETED':
      return 'completed';
    case 'CANCELLED':
      return 'cancelled';
    default:
      return 'requested';
  }
}

function mapBooking(b: Row) {
  const farmer = (b.farmer || {}) as Row;
  const field = (b.field || {}) as Row;
  const village = (b.village || {}) as Row;
  const service = (b.rentalService || {}) as Row;
  const dateStr = String(b.requiredDate ?? b.createdAt ?? new Date().toISOString()).slice(0, 10);
  const startRaw = b.preferredStartTime ? String(b.preferredStartTime) : `${dateStr}T09:00:00Z`;
  const startIso = startRaw.includes('T') ? startRaw : `${dateStr}T${startRaw}`;
  const endRaw = b.preferredEndTime ? String(b.preferredEndTime) : '';
  const endIso = endRaw
    ? endRaw.includes('T')
      ? endRaw
      : `${dateStr}T${endRaw}`
    : new Date(new Date(startIso).getTime() + 2 * 3600000).toISOString();

  return {
    id: String(b.id ?? ''),
    farmer_id: String(farmer.id ?? b.farmerId ?? ''),
    farmer_name: String(farmer.fullName ?? b.farmerName ?? '—'),
    farmer_phone: String(farmer.mobileNumber ?? ''),
    farmer_village: String(village.name ?? b.villageName ?? '—'),
    field_id: (field.id as string | null) ?? null,
    field_name: (field.name as string | null) ?? null,
    field_crop: (b.cropType as string | null) ?? null,
    field_area_acres: field.areaAcres !== undefined ? String(field.areaAcres) : String(b.fieldAreaAcres ?? ''),
    equipment_id: String(b.requestedEquipmentId ?? ''),
    equipment_name: String(service.name ?? b.serviceName ?? 'Equipment'),
    equipment_category: String(service.name ?? ''),
    operator_id: (b.preferredOperatorId as string | null) ?? null,
    operator_name: null,
    start_at: startIso,
    end_at: endIso,
    status: mapBookingStatus(b.status),
    agreed_rate_paise: rupeesToPaise(b.agreedRate ?? 0),
    agreed_billing_unit: String(b.billingUnit ?? 'HOUR').toLowerCase() as 'hour' | 'acre' | 'day',
    needs_rescheduling: false,
    group_name: null,
    priority: Number(b.priorityScore ?? 0),
    notes: (b.specialInstructions as string | null) ?? null,
    created_at: String(b.createdAt ?? new Date().toISOString()),
  };
}

function mapInvoice(inv: Row) {
  const farmer = (inv.farmer || {}) as Row;
  const rawStatus = String(inv.status ?? '').toUpperCase();
  const paymentStatus =
    rawStatus === 'PAID' ? 'paid' : rawStatus === 'PARTIALLY_PAID' ? 'partial' : 'unpaid';
  return {
    id: String(inv.id ?? ''),
    booking_id: String(inv.booking_id ?? inv.bookingId ?? inv.invoice_number ?? ''),
    total_paise: rupeesToPaise(inv.total_amount ?? inv.totalAmount ?? 0),
    paid_paise: rupeesToPaise(inv.amount_paid ?? inv.amountPaid ?? 0),
    outstanding_paise: rupeesToPaise(inv.outstanding_balance ?? inv.outstandingBalance ?? 0),
    quantity_thousandths: '1000',
    rate_paise: rupeesToPaise(inv.rental_amount ?? inv.total_amount ?? 0),
    discount_paise: rupeesToPaise(inv.discount_amount ?? 0),
    created_at: String(inv.invoice_date ?? inv.created_at ?? new Date().toISOString()),
    farmer_id: String(farmer.id ?? inv.farmer_id ?? inv.farmerId ?? ''),
    farmer_name: String(farmer.fullName ?? inv.farmer_name ?? '—'),
    farmer_phone: String(farmer.mobileNumber ?? inv.farmer_mobile ?? ''),
    farmer_village: String(inv.village_name ?? '—'),
    equipment_name: String(inv.equipment_name ?? inv.source_type ?? 'Rental'),
    payment_status: paymentStatus as 'paid' | 'partial' | 'unpaid',
    farmer_confirmed: true,
    payments: [],
  };
}

function mapPayment(p: Row) {
  const rawMethod = String(p.payment_method ?? p.paymentMethod ?? 'cash').toLowerCase();
  const method = rawMethod === 'upi' ? 'upi' : rawMethod === 'cash' ? 'cash' : 'credit_adjustment';
  return {
    id: String(p.id ?? ''),
    invoice_id: String(p.invoice_id ?? p.invoiceId ?? ''),
    amount_paise: rupeesToPaise(p.amount_paid ?? p.amountPaid ?? 0),
    method: method as 'cash' | 'upi' | 'credit_adjustment',
    reference: (p.transaction_ref as string | null) ?? (p.receipt_number as string | null) ?? null,
    created_at: String(p.payment_date ?? p.created_at ?? new Date().toISOString()),
    farmer_name: String(p.farmer_name ?? p.farmerName ?? '—'),
    equipment_name: String(p.invoice_number ?? ''),
  };
}

function mapDashboardToOverview(stats: Row) {
  const farmers = (stats.farmers || {}) as Row;
  const equipment = (stats.equipment || {}) as Row;
  const bookings = (stats.bookings || {}) as Row;
  const financials = (stats.financials || {}) as Row;
  return {
    farmer_count: Number(farmers.totalRegistered ?? 0),
    equipment_count: Number(equipment.total ?? 0),
    operator_count: 0,
    active_booking_count: Number(bookings.pending ?? 0),
    completed_job_count: Number(bookings.completed ?? 0),
    available_equipment_count: Number(equipment.available ?? 0),
    rented_equipment_count: Number(equipment.currentlyRented ?? 0) + Number(equipment.reserved ?? 0),
    maintenance_equipment_count: Number(equipment.underMaintenance ?? 0),
    retired_equipment_count: Number(equipment.outOfService ?? 0),
    fuel_expense_paise: rupeesToPaise(financials.fuelExpenses ?? 0),
    fuel_litres_total: '0',
    maintenance_cost_paise: rupeesToPaise(financials.maintenanceExpenses ?? 0),
    maintenance_alert_count: Number(equipment.underMaintenance ?? 0),
    low_stock_alert_count: 0,
    overdue_tool_count: 0,
    bookings: [
      { status: 'requested', count: Number(bookings.pending ?? 0) },
      { status: 'completed', count: Number(bookings.completed ?? 0) },
    ],
    billing: {
      billed_paise: rupeesToPaise(financials.totalRevenue ?? 0),
      collected_paise: rupeesToPaise(financials.totalCollected ?? 0),
      outstanding_paise: rupeesToPaise(financials.totalOutstandingDues ?? 0),
    },
    equipment_utilization: [],
    monthly_revenue: [],
    village_dues: [],
    low_stock_parts: [],
    service_due_equipment: [],
  };
}

// GET list endpoints: frontend path -> backend1 path + row mapper
const LIST_ROUTES: Record<string, { path: string; map: (row: Row) => unknown }> = {
  '/api/users': { path: '/api/auth/users', map: mapUser },
  '/api/farmers': { path: '/api/farmers', map: mapFarmer },
  '/api/fields': { path: '/api/fields', map: mapField },
  '/api/equipment': { path: '/api/equipment', map: mapEquipment },
  '/api/operators': { path: '/api/operators', map: mapOperator },
  '/api/bookings': { path: '/api/bookings', map: mapBooking },
  '/api/invoices': { path: '/api/invoices', map: mapInvoice },
  '/api/payments': { path: '/api/payments', map: mapPayment },
  '/api/spare-parts': { path: '/api/inventory', map: mapSparePart },
  '/api/tools/rentals': { path: '/api/tool-rentals', map: mapToolRental },
};

// Create, update and delete calls that have a different path in backend1 (first match wins)
const WRITE_PREFIXES: Array<[string, string]> = [
  ['/api/tools/rentals', '/api/tool-rentals'],
  ['/api/tools', '/api/equipment'],
  ['/api/spare-parts', '/api/inventory'],
];

// Endpoints that only differ by name (rows are passed through unmapped)
const RENAMED_ROUTES: Record<string, string> = {
  '/api/fuel-logs': '/api/fuel',
  '/api/spare-parts/usage': '/api/inventory/usage',
};

// Raw HTTP call to backend1
async function rawFetch<T>(path: string, opts: RequestOptions = {}): Promise<Backend1Envelope<T>> {
  const method = opts.method || 'GET';
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (opts.auth !== false) {
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(0, 'Unable to reach backend1 API server. Check NEXT_PUBLIC_API_URL and CORS.');
  }

  const text = await res.text();
  let json: Backend1Envelope<T> | null = null;
  try {
    json = text ? (JSON.parse(text) as Backend1Envelope<T>) : null;
  } catch {
    json = null;
  }

  if (!res.ok) {
    if (res.status === 401 && opts.auth !== false && path !== '/api/auth/login') {
      setToken(null);
      if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
        window.dispatchEvent(new Event('agritech:unauthorized'));
      }
    }
    throw new ApiError(
      res.status,
      json?.message || json?.error || `Request failed (${res.status})`,
      json?.errors
    );
  }

  return json || {};
}

export async function apiRequest<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const { data } = await apiRequestWithMeta<T>(path, opts);
  return data;
}

export async function apiRequestWithMeta<T>(
  path: string,
  opts: RequestOptions = {}
): Promise<{ data: T; totalCount: number | null }> {
  const method = opts.method || 'GET';
  const [pathname, query = ''] = path.split('?');
  const qs = query ? `?${query}` : '';

  // Auth login: map { email, password } -> { username, password }
  if (pathname === '/api/auth/login' && method === 'POST') {
    const body = (opts.body || {}) as Row;
    const payload = {
      username: String(body.username ?? body.email ?? '').trim(),
      password: String(body.password ?? ''),
    };
    const env = await rawFetch<{ accessToken: string; user: Row }>(
      '/api/auth/login',
      { method: 'POST', body: payload, auth: false }
    );
    const data = env.data!;
    return {
      data: {
        token: data.accessToken,
        token_type: 'Bearer',
        expires_in: 28800,
        user: mapUser(data.user || {}),
      } as T,
      totalCount: null,
    };
  }

  // Auth me
  if (pathname === '/api/auth/me') {
    const env = await rawFetch<Row>('/api/auth/me', opts);
    return { data: mapUser(env.data || {}) as T, totalCount: null };
  }

  // Dashboard analytics overview
  if (pathname === '/api/analytics/overview') {
    const env = await rawFetch<Row>('/api/dashboard/stats');
    return { data: mapDashboardToOverview(env.data || {}) as T, totalCount: null };
  }

  // Plain lists: fetch rows and map each one to its UI shape
  const list = method === 'GET' ? LIST_ROUTES[pathname] : undefined;
  if (list) {
    // backend1 returns 20 rows unless told otherwise
    const params = new URLSearchParams(query);
    if (!params.has('limit')) params.set('limit', '500');
    const env = await rawFetch<Row[]>(`${list.path}?${params}`);
    const items = (Array.isArray(env.data) ? env.data : []).map(list.map);
    return { data: items as T, totalCount: env.meta?.total ?? items.length };
  }

  // Small tools are equipment; an open rental tells who has one
  if (pathname === '/api/tools' && method === 'GET') {
    const [tools, rentals, services] = await Promise.all([
      rawFetch<Row[]>('/api/equipment?isSmallTool=true&limit=500'),
      rawFetch<Row[]>('/api/tool-rentals'),
      rawFetch<Row[]>('/api/bookings/services'),
    ]);
    const rateCards = (services.data ?? []).find((s) => s.code === 'SMALL_TOOLS')?.rateCards as Row[] | undefined;
    const dailyRate = rateCards?.find((card) => !card.farmerGroupId)?.rateAmount;
    const open = new Map(
      (rentals.data ?? []).filter((r) => !r.actual_return_date).map((r) => [r.equipment_id, r]),
    );
    const items = (tools.data ?? []).map((tool) => mapTool(tool, dailyRate, open.get(tool.id)));
    return { data: items as T, totalCount: items.length };
  }

  // Writes under a different backend1 path
  const prefix = method === 'GET' ? undefined : WRITE_PREFIXES.find(([from]) => `${pathname}/`.startsWith(`${from}/`));
  if (prefix) {
    const env = await rawFetch<T>(pathname.replace(prefix[0], prefix[1]), opts);
    return { data: env.data as T, totalCount: null };
  }

  // Same data under a different backend1 path
  const renamed = method === 'GET' ? RENAMED_ROUTES[pathname] : undefined;
  if (renamed) {
    const env = await rawFetch<Row[]>(`${renamed}${qs}`, opts);
    const rows = Array.isArray(env.data) ? env.data : null;
    return { data: (rows ?? []) as T, totalCount: rows?.length ?? null };
  }

  // Maintenance alerts
  if (pathname === '/api/alerts/maintenance') {
    return { data: [] as unknown as T, totalCount: 0 };
  }

  // Create user
  if (pathname === '/api/users' && method === 'POST') {
    const body = (opts.body || {}) as Row;
    const email = String(body.email ?? '').trim();
    const rawUsername = String(body.username ?? (email.includes('@') ? email.split('@')[0] : email)).trim();
    const providedMobile = String(body.mobileNumber ?? '').replace(/\D/g, '');
    const fallbackMobile = `9${String(Date.now()).slice(-9)}`;
    const payload = {
      fullName: String(body.fullName ?? body.name ?? '').trim(),
      username: rawUsername.replace(/[^a-zA-Z0-9_.-]/g, '_'),
      email: email.includes('@') ? email : null,
      mobileNumber: providedMobile.length >= 10 ? providedMobile.slice(-10) : fallbackMobile,
      password: String(body.password ?? ''),
      role: BACKEND_ROLES[String(body.role ?? 'staff').toLowerCase()] || String(body.role ?? 'ACCOUNTANT').toUpperCase(),
      language: 'HI',
    };
    const env = await rawFetch<Row>('/api/auth/users', { method: 'POST', body: payload });
    return { data: mapUser(env.data || {}) as T, totalCount: null };
  }

  // Update / activate / deactivate user
  if (/^\/api\/users\/[^/]+$/.test(pathname) && method === 'PATCH') {
    const id = pathname.split('/').pop();
    const body = (opts.body || {}) as Row;
    const payload: Row = {};
    if (body.active !== undefined) payload.isActive = Boolean(body.active);
    if (body.isActive !== undefined) payload.isActive = Boolean(body.isActive);
    if (body.name !== undefined) payload.fullName = String(body.name).trim();
    if (body.fullName !== undefined) payload.fullName = String(body.fullName).trim();
    if (body.email !== undefined) payload.email = body.email;
    if (body.mobileNumber !== undefined) payload.mobileNumber = body.mobileNumber;
    if (body.role !== undefined) {
      payload.role = BACKEND_ROLES[String(body.role).toLowerCase()] || String(body.role).toUpperCase();
    }
    const env = await rawFetch<Row>(`/api/auth/users/${id}`, {
      method: 'PATCH',
      body: payload,
    });
    return { data: mapUser(env.data || {}) as T, totalCount: null };
  }

  // Create or update farmer (map { name, phone, village, district, notes } -> backend1 schema + resolve villageId)
  if ((pathname === '/api/farmers' && method === 'POST') || (/^\/api\/farmers\/[^/]+$/.test(pathname) && method === 'PATCH')) {
    const body = (opts.body || {}) as Row;
    const payload: Row = {};
    if (body.name !== undefined || body.fullName !== undefined) {
      payload.fullName = String(body.fullName ?? body.name ?? '').trim();
    }
    if (body.phone !== undefined || body.mobileNumber !== undefined) {
      payload.mobileNumber = String(body.mobileNumber ?? body.phone ?? '').trim();
    }
    if (body.notes !== undefined) {
      payload.notes = body.notes ? String(body.notes).trim() : null;
    }
    if (body.villageId) {
      payload.villageId = String(body.villageId);
    } else if (typeof body.village === 'string' && body.village.trim()) {
      const villageName = body.village.trim();
      const district = String(body.district ?? 'Indore').trim() || 'Indore';
      const vEnv = await rawFetch<Array<{ id: string; name: string }>>('/api/farmers/villages');
      const existing = (Array.isArray(vEnv.data) ? vEnv.data : []).find(
        (v) => v.name.toLowerCase() === villageName.toLowerCase(),
      );
      if (existing) {
        payload.villageId = existing.id;
      } else {
        const created = await rawFetch<{ id: string }>('/api/farmers/villages', {
          method: 'POST',
          body: {
            name: villageName,
            district,
            state: 'Madhya Pradesh',
            bighaToAcreFactor: 0.62,
            defaultTravelMins: 20,
          },
        });
        payload.villageId = created.data!.id;
      }
    }
    const env = await rawFetch<Row>(pathname, { method, body: payload });
    return { data: mapFarmer(env.data || {}) as T, totalCount: null };
  }

  // Farmer detail
  if (/^\/api\/farmers\/[^/]+$/.test(pathname) && method === 'GET') {
    const env = await rawFetch<Row>(pathname);
    const f = env.data || {};
    const mapped = mapFarmer(f);
    const fields = (Array.isArray(f.fields) ? f.fields : []).map((x) =>
      mapField(x as Row)
    );
    return {
      data: {
        ...mapped,
        summary: {
          field_count: fields.length,
          booking_count: mapped.booking_count,
          total_billed_paise: mapped.total_billed_paise,
          total_paid_paise: mapped.total_paid_paise,
          outstanding_paise: mapped.outstanding_paise,
        },
        fields,
        bookings: [],
        invoices: [],
        tool_rentals: [],
      } as T,
      totalCount: null,
    };
  }

  // Booking status update
  if (/^\/api\/bookings\/[^/]+$/.test(pathname) && method === 'PATCH') {
    const body = (opts.body || {}) as Row;
    const patched: Row = { ...body };
    if (typeof patched.status === 'string') {
      patched.status = patched.status.toUpperCase();
    }
    const env = await rawFetch<Row>(pathname, { method: 'PATCH', body: patched });
    return { data: mapBooking(env.data || {}) as T, totalCount: null };
  }

  // Not provided by backend1 yet
  if (pathname === '/api/fuel-logs/summary') {
    return {
      data: {
        totals: { total_litres: '0', total_cost_paise: '0', log_count: 0 },
        by_equipment: [],
      } as T,
      totalCount: null,
    };
  }

  // Jobs / schedules / maintenance passthrough (unwrap backend1 envelope)
  const env = await rawFetch<T>(path, opts);
  const unwrapped = env.data !== undefined ? env.data : (env as unknown as T);
  return {
    data: unwrapped,
    totalCount: env.meta?.total ?? (Array.isArray(unwrapped) ? unwrapped.length : null),
  };
}
