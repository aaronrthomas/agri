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

function rupeesToPaise(val: unknown): string {
  const n = Number(val ?? 0);
  if (!Number.isFinite(n)) return '0';
  return String(Math.round(n * 100));
}

function mapUser(u: Record<string, unknown>) {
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

function mapFarmer(f: Record<string, unknown>) {
  const village = (f.village || {}) as Record<string, unknown>;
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

function mapField(fld: Record<string, unknown>) {
  const farmer = (fld.farmer || {}) as Record<string, unknown>;
  const village = (fld.village || {}) as Record<string, unknown>;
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

function mapEquipment(e: Record<string, unknown>) {
  const category = (e.category || {}) as Record<string, unknown>;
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

function mapOperator(o: Record<string, unknown>) {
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

function mapBooking(b: Record<string, unknown>) {
  const farmer = (b.farmer || {}) as Record<string, unknown>;
  const field = (b.field || {}) as Record<string, unknown>;
  const village = (b.village || {}) as Record<string, unknown>;
  const service = (b.rentalService || {}) as Record<string, unknown>;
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

function mapInvoice(inv: Record<string, unknown>) {
  const farmer = (inv.farmer || {}) as Record<string, unknown>;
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
    farmer_id: String(farmer.id ?? inv.farmer_id ?? ''),
    farmer_name: String(farmer.fullName ?? inv.farmer_name ?? '—'),
    farmer_phone: String(farmer.mobileNumber ?? inv.farmer_mobile ?? ''),
    farmer_village: String(inv.village_name ?? '—'),
    equipment_name: String(inv.equipment_name ?? inv.source_type ?? 'Rental'),
    payment_status: paymentStatus as 'paid' | 'partial' | 'unpaid',
    farmer_confirmed: true,
    payments: [],
  };
}

function mapPayment(p: Record<string, unknown>) {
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

function mapDashboardToOverview(stats: Record<string, unknown>) {
  const farmers = (stats.farmers || {}) as Record<string, unknown>;
  const equipment = (stats.equipment || {}) as Record<string, unknown>;
  const bookings = (stats.bookings || {}) as Record<string, unknown>;
  const financials = (stats.financials || {}) as Record<string, unknown>;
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
    const body = (opts.body || {}) as Record<string, unknown>;
    const payload = {
      username: String(body.username ?? body.email ?? '').trim(),
      password: String(body.password ?? ''),
    };
    const env = await rawFetch<{ accessToken: string; user: Record<string, unknown> }>(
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
    const env = await rawFetch<Record<string, unknown>>('/api/auth/me', opts);
    return { data: mapUser(env.data || {}) as T, totalCount: null };
  }

  // Dashboard analytics overview
  if (pathname === '/api/analytics/overview') {
    const env = await rawFetch<Record<string, unknown>>('/api/dashboard/stats');
    return { data: mapDashboardToOverview(env.data || {}) as T, totalCount: null };
  }

  // Maintenance alerts
  if (pathname === '/api/alerts/maintenance') {
    return { data: [] as unknown as T, totalCount: 0 };
  }

  // Users list
  if (pathname === '/api/users' && method === 'GET') {
    const env = await rawFetch<Record<string, unknown>[]>('/api/auth/users');
    const items = (Array.isArray(env.data) ? env.data : []).map(mapUser);
    return { data: items as T, totalCount: items.length };
  }

  // Create user
  if (pathname === '/api/users' && method === 'POST') {
    const body = (opts.body || {}) as Record<string, unknown>;
    const roleMap: Record<string, string> = {
      owner: 'ADMIN',
      manager: 'MANAGER',
      staff: 'ACCOUNTANT',
      operator: 'OPERATOR',
    };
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
      role: roleMap[String(body.role ?? 'staff').toLowerCase()] || String(body.role ?? 'ACCOUNTANT').toUpperCase(),
      language: 'HI',
    };
    const env = await rawFetch<Record<string, unknown>>('/api/auth/users', { method: 'POST', body: payload });
    return { data: mapUser(env.data || {}) as T, totalCount: null };
  }

  // Update / activate / deactivate user
  if (/^\/api\/users\/[^/]+$/.test(pathname) && method === 'PATCH') {
    const id = pathname.split('/').pop();
    const body = (opts.body || {}) as Record<string, unknown>;
    const roleMap: Record<string, string> = {
      owner: 'ADMIN',
      manager: 'MANAGER',
      staff: 'ACCOUNTANT',
      operator: 'OPERATOR',
    };
    const payload: Record<string, unknown> = {};
    if (body.active !== undefined) payload.isActive = Boolean(body.active);
    if (body.isActive !== undefined) payload.isActive = Boolean(body.isActive);
    if (body.name !== undefined) payload.fullName = String(body.name).trim();
    if (body.fullName !== undefined) payload.fullName = String(body.fullName).trim();
    if (body.email !== undefined) payload.email = body.email;
    if (body.mobileNumber !== undefined) payload.mobileNumber = body.mobileNumber;
    if (body.role !== undefined) {
      payload.role = roleMap[String(body.role).toLowerCase()] || String(body.role).toUpperCase();
    }
    const env = await rawFetch<Record<string, unknown>>(`/api/auth/users/${id}`, {
      method: 'PATCH',
      body: payload,
    });
    return { data: mapUser(env.data || {}) as T, totalCount: null };
  }

  // Farmers list
  if (pathname === '/api/farmers' && method === 'GET') {
    const env = await rawFetch<Record<string, unknown>[]>(`/api/farmers${qs}`);
    const items = (Array.isArray(env.data) ? env.data : []).map(mapFarmer);
    return { data: items as T, totalCount: env.meta?.total ?? items.length };
  }

  // Create or update farmer (map { name, phone, village, district, notes } -> backend1 schema + resolve villageId)
  if ((pathname === '/api/farmers' && method === 'POST') || (/^\/api\/farmers\/[^/]+$/.test(pathname) && method === 'PATCH')) {
    const body = (opts.body || {}) as Record<string, unknown>;
    const payload: Record<string, unknown> = {};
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
    const env = await rawFetch<Record<string, unknown>>(pathname, { method, body: payload });
    return { data: mapFarmer(env.data || {}) as T, totalCount: null };
  }

  // Farmer detail
  if (/^\/api\/farmers\/[^/]+$/.test(pathname) && method === 'GET') {
    const env = await rawFetch<Record<string, unknown>>(pathname);
    const f = env.data || {};
    const mapped = mapFarmer(f);
    const fields = (Array.isArray(f.fields) ? f.fields : []).map((x) =>
      mapField(x as Record<string, unknown>)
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

  // Fields list
  if (pathname === '/api/fields' && method === 'GET') {
    const env = await rawFetch<Record<string, unknown>[]>(`/api/fields${qs}`);
    const items = (Array.isArray(env.data) ? env.data : []).map(mapField);
    return { data: items as T, totalCount: items.length };
  }

  // Equipment list
  if (pathname === '/api/equipment' && method === 'GET') {
    const env = await rawFetch<Record<string, unknown>[]>(`/api/equipment${qs}`);
    const items = (Array.isArray(env.data) ? env.data : []).map(mapEquipment);
    return { data: items as T, totalCount: env.meta?.total ?? items.length };
  }

  // Operators list
  if (pathname === '/api/operators' && method === 'GET') {
    const env = await rawFetch<Record<string, unknown>[]>(`/api/operators${qs}`);
    const items = (Array.isArray(env.data) ? env.data : []).map(mapOperator);
    return { data: items as T, totalCount: items.length };
  }

  // Bookings list
  if (pathname === '/api/bookings' && method === 'GET') {
    const env = await rawFetch<Record<string, unknown>[]>(`/api/bookings${qs}`);
    const items = (Array.isArray(env.data) ? env.data : []).map(mapBooking);
    return { data: items as T, totalCount: env.meta?.total ?? items.length };
  }

  // Booking status update
  if (/^\/api\/bookings\/[^/]+$/.test(pathname) && method === 'PATCH') {
    const body = (opts.body || {}) as Record<string, unknown>;
    const patched: Record<string, unknown> = { ...body };
    if (typeof patched.status === 'string') {
      patched.status = patched.status.toUpperCase();
    }
    const env = await rawFetch<Record<string, unknown>>(pathname, { method: 'PATCH', body: patched });
    return { data: mapBooking(env.data || {}) as T, totalCount: null };
  }

  // Invoices list
  if (pathname === '/api/invoices' && method === 'GET') {
    const env = await rawFetch<Record<string, unknown>[]>(`/api/invoices${qs}`);
    const items = (Array.isArray(env.data) ? env.data : []).map(mapInvoice);
    return { data: items as T, totalCount: items.length };
  }

  // Payments list
  if (pathname === '/api/payments' && method === 'GET') {
    const env = await rawFetch<Record<string, unknown>[]>(`/api/payments${qs}`);
    const items = (Array.isArray(env.data) ? env.data : []).map(mapPayment);
    return { data: items as T, totalCount: items.length };
  }

  // Fuel logs routes
  if (pathname === '/api/fuel-logs/summary') {
    return {
      data: {
        totals: { total_litres: '0', total_cost_paise: '0', log_count: 0 },
        by_equipment: [],
      } as T,
      totalCount: null,
    };
  }
  if (pathname === '/api/fuel-logs') {
    const env = await rawFetch<Record<string, unknown>[]>(`/api/fuel${qs}`, opts);
    return {
      data: (Array.isArray(env.data) ? env.data : []) as T,
      totalCount: Array.isArray(env.data) ? env.data.length : null,
    };
  }

  // Spare parts routes
  if (pathname === '/api/spare-parts/usage') {
    return { data: [] as unknown as T, totalCount: 0 };
  }
  if (pathname === '/api/spare-parts') {
    const env = await rawFetch<Record<string, unknown>[]>(`/api/inventory${qs}`, opts);
    return {
      data: (Array.isArray(env.data) ? env.data : []) as T,
      totalCount: Array.isArray(env.data) ? env.data.length : null,
    };
  }

  // Small tools routes
  if (pathname === '/api/tools' || pathname === '/api/tools/rentals') {
    const env = await rawFetch<Record<string, unknown>[]>(`/api/tool-rentals${qs}`, opts);
    return {
      data: (Array.isArray(env.data) ? env.data : []) as T,
      totalCount: Array.isArray(env.data) ? env.data.length : null,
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
