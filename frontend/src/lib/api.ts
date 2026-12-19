export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'
).replace(/\/$/, '');

const TOKEN_STORAGE_KEY = 'krishifleet-token';

export interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  tokenOverride?: string | null,
): Promise<ApiEnvelope<T>> {
  const token = tokenOverride !== undefined ? tokenOverride : getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
    cache: 'no-store',
  });

  const payload = (await res.json().catch(() => null)) as ApiEnvelope<T> | { error?: string; message?: string } | null;

  if (!res.ok) {
    const message =
      (payload && 'message' in payload && payload.message) ||
      (payload && 'error' in payload && payload.error) ||
      `Request failed (${res.status})`;
    throw new ApiError(String(message), res.status);
  }

  return payload as ApiEnvelope<T>;
}

// Backend1 domain types (subset used by frontend views)
export interface BackendUser {
  id: string;
  username: string;
  fullName: string;
  email?: string | null;
  mobileNumber?: string | null;
  role: 'ADMIN' | 'MANAGER' | 'OPERATOR' | 'ACCOUNTANT' | string;
}

export interface LoginResponse {
  accessToken: string;
  user: BackendUser;
}

export interface HealthResponse {
  success: boolean;
  service: string;
  database: string;
  timestamp: string;
}

export interface DashboardStats {
  period: { startDate: string; endDate: string; preset?: string };
  farmers: { totalRegistered: number };
  equipment: {
    total: number;
    available: number;
    reserved: number;
    currentlyRented: number;
    underMaintenance: number;
    outOfService: number;
  };
  bookings: { pending: number; completed: number };
  financials: {
    totalRevenue: number;
    totalCollected: number;
    totalOutstandingDues: number;
    fuelExpenses: number;
    maintenanceExpenses: number;
    operatorExpenses: number;
    totalOperationalExpenses: number;
    netOperatingMargin: number;
  };
  subsidies: {
    claimCount: number;
    totalClaimed: number;
    totalReceived: number;
    totalPending: number;
  };
}

export interface BackendFarmer {
  id: string;
  farmerCode: string;
  fullName: string;
  mobileNumber: string;
  status: string;
  outstandingBalance: string | number;
  village: { id: string; name: string; district: string; bighaToAcreFactor?: number };
  farmerGroup?: { id: string; code: string; name: string } | null;
  fieldsCount: number;
  bookingsCount: number;
}

export interface BackendEquipment {
  id: string;
  equipmentCode: string;
  name: string;
  registrationNumber: string | null;
  serialNumber: string | null;
  brand: string | null;
  modelName: string | null;
  condition: string;
  status: string;
  hourMeterReading: string | number;
  lastServiceDate: string | null;
  nextServiceDueHours: string | number | null;
  serviceStatus?: string;
  hoursUntilService?: number | null;
  category: { id: string; code: string; name: string; isSmallTool: boolean };
}

export interface BackendBooking {
  id: string;
  bookingCode: string;
  requiredDate: string;
  preferredStartTime: string | null;
  preferredEndTime: string | null;
  fieldAreaAcres: string | number | null;
  cropType: string | null;
  season: string | null;
  billingUnit: string;
  agreedRate: string | number;
  status: string;
  farmer: { id: string; farmerCode: string; fullName: string; mobileNumber: string };
  field: { id: string; name: string; areaAcres: string | number };
  village: { id: string; name: string };
  rentalService: { id: string; code: string; name: string };
}

export interface BackendVillage {
  id: string;
  name: string;
  district: string;
  state?: string;
  bighaToAcreFactor?: number;
}

export interface BackendField {
  id: string;
  name: string;
  areaAcres: string | number;
  cropType?: string;
  farmerId?: string;
  villageId?: string;
  farmer?: { id: string; fullName: string };
  village?: { id: string; name: string };
}

export interface BackendEquipmentCategory {
  id: string;
  code: string;
  name: string;
  isSmallTool: boolean;
}

export interface BackendRentalService {
  id: string;
  code: string;
  name: string;
  billingUnit?: string;
  baseRate?: number | string;
}

export interface CreateFarmerInput {
  fullName: string;
  mobileNumber: string;
  villageId: string;
  address?: string;
  preferredLanguage?: 'EN' | 'HI';
  notes?: string;
}

export interface CreateFieldInput {
  farmerId: string;
  villageId: string;
  name: string;
  areaValue: number;
  areaUnit?: 'ACRE' | 'BIGHA';
  cropType?: 'WHEAT' | 'RICE' | 'SOYBEAN' | 'COTTON' | 'SUGARCANE' | 'MAIZE' | 'GRAM' | 'OTHERS';
  locationNotes?: string;
}

export interface CreateEquipmentInput {
  name: string;
  categoryId: string;
  registrationNumber?: string;
  brand?: string;
  modelName?: string;
  hourMeterReading?: number;
  serviceIntervalHrs?: number;
  notes?: string;
}

export interface CreateBookingInput {
  farmerId: string;
  fieldId: string;
  rentalServiceId: string;
  requestedEquipmentId?: string;
  requiredDate: string; // YYYY-MM-DD
  preferredStartTime: string; // ISO datetime
  estimatedDurationMins?: number;
  cropType?: 'WHEAT' | 'RICE' | 'SOYBEAN' | 'COTTON' | 'SUGARCANE' | 'MAIZE' | 'GRAM' | 'OTHERS';
  specialInstructions?: string;
}

export interface RecordPaymentInput {
  farmerId: string;
  invoiceId?: string;
  amountPaid: number;
  paymentMethod: 'CASH' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE';
  transactionRef?: string;
  remarks?: string;
}

export interface BackendInvoice {
  id: string;
  invoice_number: string;
  invoice_date: string;
  due_date: string | null;
  status: string;
  total_amount: string | number;
  amount_paid: string | number;
  outstanding_balance: string | number;
  rental_amount?: string | number;
  additional_charges?: string | number;
  tax_amount?: string | number;
  source_type?: string;
  farmer?: { id: string; farmerCode: string; fullName: string; mobileNumber: string };
}

export const api = {
  async checkHealth(): Promise<HealthResponse> {
    const res = await fetch(`${API_BASE_URL}/health`, { cache: 'no-store' });
    return (await res.json()) as HealthResponse;
  },

  async login(username: string, password: string): Promise<LoginResponse> {
    const res = await request<LoginResponse>(
      '/api/auth/login',
      { method: 'POST', body: JSON.stringify({ username, password }) },
      null,
    );
    setStoredToken(res.data.accessToken);
    return res.data;
  },

  async logout(): Promise<void> {
    try {
      await request<null>('/api/auth/logout', { method: 'POST' });
    } finally {
      setStoredToken(null);
    }
  },

  async getMe(): Promise<BackendUser> {
    const res = await request<BackendUser>('/api/auth/me');
    return res.data;
  },

  async getDashboardStats(preset?: string): Promise<DashboardStats> {
    const qs = preset ? `?preset=${encodeURIComponent(preset)}` : '';
    const res = await request<DashboardStats>(`/api/dashboard/stats${qs}`);
    return res.data;
  },

  async getFarmers(params?: { search?: string; limit?: number }): Promise<{ items: BackendFarmer[]; total: number }> {
    const sp = new URLSearchParams();
    sp.set('limit', String(params?.limit ?? 50));
    if (params?.search) sp.set('search', params.search);
    const res = await request<BackendFarmer[]>(`/api/farmers?${sp.toString()}`);
    return { items: res.data || [], total: res.meta?.total ?? (res.data?.length ?? 0) };
  },

  async getEquipment(params?: { search?: string; limit?: number }): Promise<{ items: BackendEquipment[]; total: number }> {
    const sp = new URLSearchParams();
    sp.set('limit', String(params?.limit ?? 50));
    if (params?.search) sp.set('search', params.search);
    const res = await request<BackendEquipment[]>(`/api/equipment?${sp.toString()}`);
    return { items: res.data || [], total: res.meta?.total ?? (res.data?.length ?? 0) };
  },

  async getBookings(params?: { limit?: number; status?: string }): Promise<{ items: BackendBooking[]; total: number }> {
    const sp = new URLSearchParams();
    sp.set('limit', String(params?.limit ?? 50));
    if (params?.status) sp.set('status', params.status);
    const res = await request<BackendBooking[]>(`/api/bookings?${sp.toString()}`);
    return { items: res.data || [], total: res.meta?.total ?? (res.data?.length ?? 0) };
  },

  async getInvoices(): Promise<BackendInvoice[]> {
    const res = await request<BackendInvoice[]>('/api/invoices');
    return res.data || [];
  },

  async updateBookingStatus(id: string, status: string): Promise<unknown> {
    const res = await request(`/api/bookings/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    return res.data;
  },

  async cancelBooking(id: string, reason: string): Promise<unknown> {
    const res = await request(`/api/bookings/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
    return res.data;
  },

  async getVillages(): Promise<BackendVillage[]> {
    const res = await request<BackendVillage[]>('/api/farmers/villages');
    return res.data || [];
  },

  async getFields(farmerId?: string): Promise<BackendField[]> {
    const qs = farmerId ? `?farmerId=${encodeURIComponent(farmerId)}` : '';
    const res = await request<BackendField[]>(`/api/fields${qs}`);
    return res.data || [];
  },

  async getEquipmentCategories(): Promise<BackendEquipmentCategory[]> {
    const res = await request<BackendEquipmentCategory[]>('/api/equipment/categories');
    return res.data || [];
  },

  async getRentalServices(): Promise<BackendRentalService[]> {
    const res = await request<BackendRentalService[]>('/api/bookings/services');
    return res.data || [];
  },

  async createFarmer(input: CreateFarmerInput): Promise<BackendFarmer> {
    const res = await request<BackendFarmer>('/api/farmers', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return res.data;
  },

  async createField(input: CreateFieldInput): Promise<BackendField> {
    const res = await request<BackendField>('/api/fields', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return res.data;
  },

  async createEquipment(input: CreateEquipmentInput): Promise<BackendEquipment> {
    const res = await request<BackendEquipment>('/api/equipment', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return res.data;
  },

  async createBooking(input: CreateBookingInput): Promise<BackendBooking> {
    const res = await request<BackendBooking>('/api/bookings', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return res.data;
  },

  async recordPayment(input: RecordPaymentInput): Promise<unknown> {
    const res = await request('/api/payments', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return res.data;
  },
};
