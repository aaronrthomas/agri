'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { getInitials, navPages, roleUsers, sharedSeed } from '@/data/mockData';
import {
  api,
  ApiError,
  getStoredToken,
  setStoredToken,
  type BackendBooking,
  type BackendEquipment,
  type BackendEquipmentCategory,
  type BackendFarmer,
  type BackendInvoice,
  type BackendRentalService,
  type BackendUser,
  type BackendVillage,
  type DashboardStats,
} from '@/lib/api';

export type CreateModalType = 'farmer' | 'equipment' | 'payment' | 'field' | null;
import type {
  DrawerState,
  Equipment,
  Farmer,
  Invoice,
  Job,
  PageKey,
  RoleKey,
  SharedBooking,
  SharedState,
  TimeRange,
  ToastItem,
} from '@/types';

export type ApiStatus = 'checking' | 'connected' | 'offline';

function mapBackendBookingStatus(status: string): string {
  switch (status.toUpperCase()) {
    case 'PENDING':
      return 'Pending';
    case 'CONFIRMED':
      return 'Confirmed';
    case 'SCHEDULED':
      return 'Scheduled';
    case 'IN_PROGRESS':
      return 'In Progress';
    case 'COMPLETED':
      return 'Completed';
    case 'CANCELLED':
      return 'Cancelled';
    default:
      return status;
  }
}

function mapBackendEquipmentStatus(status: string): string {
  switch (status.toUpperCase()) {
    case 'AVAILABLE':
      return 'Available';
    case 'RESERVED':
      return 'Reserved';
    case 'IN_USE':
      return 'In Use';
    case 'UNDER_MAINTENANCE':
      return 'Maintenance Due';
    case 'OUT_OF_SERVICE':
      return 'Repair';
    default:
      return status;
  }
}

function mapBackendInvoiceStatus(status: string): string {
  switch (status.toUpperCase()) {
    case 'PAID':
      return 'Paid';
    case 'PARTIALLY_PAID':
      return 'Partially paid';
    case 'OVERDUE':
      return 'Overdue';
    case 'ISSUED':
    case 'UNPAID':
      return 'Pending';
    case 'CANCELLED':
      return 'Cancelled';
    default:
      return status;
  }
}

function formatShortDate(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function toSharedBooking(b: BackendBooking): SharedBooking {
  const area = Number(b.fieldAreaAcres ?? b.field?.areaAcres ?? 0);
  const rate = Number(b.agreedRate ?? 0);
  const amount = b.billingUnit === 'ACRE' && area > 0 ? Math.round(area * rate) : Math.round(rate);
  const time =
    b.preferredStartTime && b.preferredEndTime
      ? `${b.preferredStartTime.slice(0, 5)} – ${b.preferredEndTime.slice(0, 5)}`
      : b.preferredStartTime?.slice(0, 5) || 'Scheduled slot';
  return {
    id: b.bookingCode || b.id,
    farmer: b.farmer?.fullName || 'Unknown Farmer',
    village: b.village?.name || '—',
    field: b.field?.name || '—',
    equipment: b.rentalService?.name || 'Equipment',
    operator: 'Assigned',
    date: formatShortDate(b.requiredDate),
    time,
    area,
    amount,
    status: mapBackendBookingStatus(b.status),
    verified: b.status.toUpperCase() === 'COMPLETED',
  };
}

function toFarmer(f: BackendFarmer): Farmer {
  return {
    id: f.farmerCode || f.id,
    name: f.fullName,
    initials: getInitials(f.fullName),
    phone: f.mobileNumber,
    village: f.village?.name || '—',
    fields: Number(f.fieldsCount ?? 0),
    bookings: Number(f.bookingsCount ?? 0),
    balance: Number(f.outstandingBalance ?? 0),
    status: f.status === 'ACTIVE' ? 'Active' : f.status,
  };
}

function toEquipment(e: BackendEquipment): Equipment {
  const hours = Number(e.hourMeterReading ?? 0);
  const dueHrs = e.nextServiceDueHours !== null && e.nextServiceDueHours !== undefined
    ? `${Number(e.nextServiceDueHours)} hrs`
    : 'Not scheduled';
  return {
    id: e.equipmentCode || e.id,
    name: e.name,
    type: e.category?.name || 'Equipment',
    model: [e.brand, e.modelName].filter(Boolean).join(' ') || '—',
    reg: e.registrationNumber || e.serialNumber || '—',
    status: mapBackendEquipmentStatus(e.status),
    operator: '—',
    hours: `${hours} hrs`,
    last: e.lastServiceDate ? formatShortDate(e.lastServiceDate) : '—',
    due: dueHrs,
    revenue: '—',
    utilization: '—',
  };
}

function toInvoice(inv: BackendInvoice): Invoice {
  return {
    id: inv.invoice_number || inv.id,
    farmer: inv.farmer?.fullName || 'Unknown Farmer',
    job: inv.source_type || 'RENTAL',
    amount: Number(inv.total_amount ?? 0),
    status: mapBackendInvoiceStatus(inv.status),
    date: formatShortDate(inv.invoice_date),
  };
}

const STORAGE_SHARED = 'krishifleet-shared';
const STORAGE_ROLE = 'krishifleet-role';

interface AppContextValue {
  role: RoleKey;
  page: PageKey;
  shared: SharedState;
  sharedJobs: Job[];
  bookingFilter: string;
  bookingSearch: string;
  equipmentFilter: string;
  timeRange: TimeRange;
  sidebarCollapsed: boolean;
  mobileMenuOpen: boolean;
  bookingModalOpen: boolean;
  roleSwitcherOpen: boolean;
  commandPaletteOpen: boolean;
  drawer: DrawerState | null;
  toasts: ToastItem[];
  apiStatus: ApiStatus;
  authUser: BackendUser | null;
  loginModalOpen: boolean;
  liveDashboard: DashboardStats | null;
  liveFarmers: Farmer[] | null;
  liveEquipment: Equipment[] | null;
  liveInvoices: Invoice[] | null;
  rawFarmers: BackendFarmer[];
  rawEquipment: BackendEquipment[];
  rawBookings: BackendBooking[];
  rawInvoices: BackendInvoice[];
  villages: BackendVillage[];
  equipmentCategories: BackendEquipmentCategory[];
  rentalServices: BackendRentalService[];
  createModal: CreateModalType;
  isLiveData: boolean;
  syncing: boolean;

  setBookingFilter: (value: string) => void;
  setBookingSearch: (value: string) => void;
  setEquipmentFilter: (value: string) => void;
  setTimeRange: (value: TimeRange) => void;
  toggleSidebarCollapsed: () => void;
  setMobileMenuOpen: (open: boolean) => void;
  setBookingModalOpen: (open: boolean) => void;
  setRoleSwitcherOpen: (open: boolean) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setLoginModalOpen: (open: boolean) => void;
  setCreateModal: (modal: CreateModalType) => void;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshLiveData: () => Promise<void>;
  openDrawer: (type: DrawerState['type'], id: string) => void;
  closeDrawer: () => void;
  navigate: (nextPage: PageKey) => void;
  switchRole: (nextRole: RoleKey) => void;
  addBooking: (booking: SharedBooking) => void;
  toast: (message: string, tone?: ToastItem['tone']) => void;
  dismissToast: (id: number) => void;
  triggerAction: (type: string, target?: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const actionMessages: Record<string, string> = {
  filters: 'Filters are ready for your next search.',
  export: 'Your CSV export is being prepared.',
  'export-pdf': 'Your PDF report is being prepared.',
  today: 'Showing today’s schedule.',
  'add-farmer': 'Farmer creation form opened.',
  'add-equipment': 'Equipment registration form opened.',
  'record-payment': 'Payment entry form opened.',
  'new-invoice': 'Invoice form opened.',
  'schedule-service': 'Service scheduling form opened.',
  'generic-action': 'Action panel opened.',
  'clear-booking-filter': 'Filters cleared.',
  language: 'Language preference updated.',
  'add-field': 'Field registration form opened.',
  'pay-now': 'Payment options opened.',
  'booking-details': 'Booking details opened.',
  'download-invoice': 'Invoice download prepared.',
  'edit-record': 'Edit form opened.',
};

function readInitialShared(): SharedState {
  if (typeof window === 'undefined') return sharedSeed;
  try {
    const raw = localStorage.getItem(STORAGE_SHARED);
    if (!raw) return structuredClone(sharedSeed);
    return JSON.parse(raw) as SharedState;
  } catch {
    return structuredClone(sharedSeed);
  }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [role, setRole] = useState<RoleKey>('admin');
  const [page, setPage] = useState<PageKey>('dashboard');
  const [shared, setShared] = useState<SharedState>(sharedSeed);
  const [hydrated, setHydrated] = useState(false);

  const [bookingFilter, setBookingFilter] = useState('all');
  const [bookingSearch, setBookingSearch] = useState('');
  const [equipmentFilter, setEquipmentFilter] = useState('all');
  const [timeRange, setTimeRange] = useState<TimeRange>('This week');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [roleSwitcherOpen, setRoleSwitcherOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [drawer, setDrawer] = useState<DrawerState | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastIdRef = useRef(1);

  const [apiStatus, setApiStatus] = useState<ApiStatus>('checking');
  const [authUser, setAuthUser] = useState<BackendUser | null>(null);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [liveDashboard, setLiveDashboard] = useState<DashboardStats | null>(null);
  const [liveFarmers, setLiveFarmers] = useState<Farmer[] | null>(null);
  const [liveEquipment, setLiveEquipment] = useState<Equipment[] | null>(null);
  const [liveInvoices, setLiveInvoices] = useState<Invoice[] | null>(null);
  const [liveBookings, setLiveBookings] = useState<SharedBooking[] | null>(null);
  const [rawFarmers, setRawFarmers] = useState<BackendFarmer[]>([]);
  const [rawEquipment, setRawEquipment] = useState<BackendEquipment[]>([]);
  const [rawBookings, setRawBookings] = useState<BackendBooking[]>([]);
  const [rawInvoices, setRawInvoices] = useState<BackendInvoice[]>([]);
  const [villages, setVillages] = useState<BackendVillage[]>([]);
  const [equipmentCategories, setEquipmentCategories] = useState<BackendEquipmentCategory[]>([]);
  const [rentalServices, setRentalServices] = useState<BackendRentalService[]>([]);
  const [createModal, setCreateModal] = useState<CreateModalType>(null);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    const storedRole = localStorage.getItem(STORAGE_ROLE) as RoleKey | null;
    if (storedRole && storedRole in roleUsers) {
      setRole(storedRole);
    }
    const hash = window.location.hash.replace('#', '') as PageKey;
    if (hash) {
      setPage(hash);
    }
    setShared(readInitialShared());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(STORAGE_SHARED, JSON.stringify(shared));
  }, [shared, hydrated]);

  useEffect(() => {
    const onHashChange = () => {
      const next = (window.location.hash.replace('#', '') || 'dashboard') as PageKey;
      setPage(next);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen(true);
      }
      if (e.key === 'Escape') {
        setCommandPaletteOpen(false);
        setBookingModalOpen(false);
        setDrawer(null);
        setRoleSwitcherOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    (message: string, tone: ToastItem['tone'] = 'success') => {
      const id = toastIdRef.current++;
      setToasts((prev) => [...prev, { id, message, tone }]);
      window.setTimeout(() => {
        dismissToast(id);
      }, 4200);
    },
    [dismissToast],
  );

  const refreshLiveData = useCallback(async () => {
    setSyncing(true);
    try {
      const [
        statsRes,
        farmersRes,
        equipmentRes,
        bookingsRes,
        invoicesRes,
        villagesRes,
        categoriesRes,
        servicesRes,
      ] = await Promise.allSettled([
        api.getDashboardStats(),
        api.getFarmers({ limit: 100 }),
        api.getEquipment({ limit: 100 }),
        api.getBookings({ limit: 100 }),
        api.getInvoices(),
        api.getVillages(),
        api.getEquipmentCategories(),
        api.getRentalServices(),
      ]);

      if (statsRes.status === 'fulfilled') setLiveDashboard(statsRes.value);
      if (farmersRes.status === 'fulfilled') {
        setRawFarmers(farmersRes.value.items);
        setLiveFarmers(farmersRes.value.items.map(toFarmer));
      }
      if (equipmentRes.status === 'fulfilled') {
        setRawEquipment(equipmentRes.value.items);
        setLiveEquipment(equipmentRes.value.items.map(toEquipment));
      }
      if (bookingsRes.status === 'fulfilled') {
        setRawBookings(bookingsRes.value.items);
        setLiveBookings(bookingsRes.value.items.map(toSharedBooking));
      }
      if (invoicesRes.status === 'fulfilled') {
        setRawInvoices(invoicesRes.value);
        setLiveInvoices(invoicesRes.value.map(toInvoice));
      }
      if (villagesRes.status === 'fulfilled') setVillages(villagesRes.value);
      if (categoriesRes.status === 'fulfilled') setEquipmentCategories(categoriesRes.value);
      if (servicesRes.status === 'fulfilled') setRentalServices(servicesRes.value);

      const anyUnauthorized = [statsRes, farmersRes, equipmentRes, bookingsRes, invoicesRes].some(
        (r) => r.status === 'rejected' && r.reason instanceof ApiError && r.reason.status === 401,
      );
      if (anyUnauthorized) {
        setStoredToken(null);
        setAuthUser(null);
        setLiveDashboard(null);
        setLiveFarmers(null);
        setLiveEquipment(null);
        setLiveBookings(null);
        setLiveInvoices(null);
        setRawFarmers([]);
        setRawEquipment([]);
        setRawBookings([]);
        setRawInvoices([]);
        setVillages([]);
        setEquipmentCategories([]);
        setRentalServices([]);
      }
    } finally {
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const health = await api.checkHealth();
        if (cancelled) return;
        if (health?.success) {
          setApiStatus('connected');
          const token = getStoredToken();
          if (token) {
            try {
              const me = await api.getMe();
              if (!cancelled) {
                setAuthUser(me);
                await refreshLiveData();
              }
            } catch {
              setStoredToken(null);
              if (!cancelled) setAuthUser(null);
            }
          }
        } else {
          setApiStatus('offline');
        }
      } catch {
        if (!cancelled) setApiStatus('offline');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshLiveData]);

  const login = useCallback(
    async (username: string, password: string) => {
      const res = await api.login(username, password);
      setAuthUser(res.user);
      setApiStatus('connected');
      setLoginModalOpen(false);
      await refreshLiveData();
      toast(`Connected to backend1 as ${res.user.fullName} (${res.user.role}).`);
    },
    [refreshLiveData, toast],
  );

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // Clear local session even if backend is unreachable
    }
    setAuthUser(null);
    setLiveDashboard(null);
    setLiveFarmers(null);
    setLiveEquipment(null);
    setLiveBookings(null);
    setLiveInvoices(null);
    setRawFarmers([]);
    setRawEquipment([]);
    setRawBookings([]);
    setRawInvoices([]);
    setVillages([]);
    setEquipmentCategories([]);
    setRentalServices([]);
    toast('Signed out. Showing demo data.', 'info');
  }, [toast]);

  const navigate = useCallback((nextPage: PageKey) => {
    setPage(nextPage);
    if (typeof window !== 'undefined') {
      window.location.hash = nextPage;
    }
    setMobileMenuOpen(false);
  }, []);

  const switchRole = useCallback(
    (nextRole: RoleKey) => {
      setRole(nextRole);
      if (typeof window !== 'undefined') {
        localStorage.setItem(STORAGE_ROLE, nextRole);
      }
      const nextPage: PageKey = nextRole === 'admin' ? 'dashboard' : `${nextRole}-home`;
      setPage(nextPage);
      if (typeof window !== 'undefined') {
        window.location.hash = nextPage;
      }
      setRoleSwitcherOpen(false);
      toast(`Switched to ${roleUsers[nextRole].label} workspace.`);
    },
    [toast],
  );

  const addBooking = useCallback((booking: SharedBooking) => {
    setShared((prev) => ({
      ...prev,
      bookings: [booking, ...prev.bookings],
    }));
  }, []);

  const openDrawer = useCallback((type: DrawerState['type'], id: string) => {
    setDrawer({ type, id });
  }, []);

  const closeDrawer = useCallback(() => {
    setDrawer(null);
  }, []);

  const triggerAction = useCallback(
    (type: string, target?: string) => {
      if (type === 'new-booking') {
        if (!authUser) {
          toast('Sign in to backend1 to save new bookings to PostgreSQL.', 'info');
          setLoginModalOpen(true);
          return;
        }
        setBookingModalOpen(true);
        return;
      }
      if (type === 'add-farmer') {
        if (!authUser) {
          toast('Sign in to backend1 to add farmers to PostgreSQL.', 'info');
          setLoginModalOpen(true);
          return;
        }
        setCreateModal('farmer');
        return;
      }
      if (type === 'add-equipment') {
        if (!authUser) {
          toast('Sign in to backend1 to add equipment to PostgreSQL.', 'info');
          setLoginModalOpen(true);
          return;
        }
        setCreateModal('equipment');
        return;
      }
      if (type === 'record-payment') {
        if (!authUser) {
          toast('Sign in to backend1 to record payments in PostgreSQL.', 'info');
          setLoginModalOpen(true);
          return;
        }
        setCreateModal('payment');
        return;
      }
      if (type === 'add-field') {
        if (!authUser) {
          toast('Sign in to backend1 to add fields to PostgreSQL.', 'info');
          setLoginModalOpen(true);
          return;
        }
        setCreateModal('field');
        return;
      }
      if (type === 'switch-role') {
        setRoleSwitcherOpen(true);
        return;
      }
      if (type === 'close-role-switch') {
        setRoleSwitcherOpen(false);
        return;
      }
      if (type === 'clear-booking-filter') {
        setBookingFilter('all');
        setBookingSearch('');
        toast(actionMessages[type]);
        return;
      }
      if (type === 'start-job') {
        const match = rawBookings.find((b) => b.bookingCode === target || b.id === target);
        if (authUser && match) {
          api
            .updateBookingStatus(match.id, 'IN_PROGRESS')
            .then(async () => {
              await refreshLiveData();
              toast('Job started and saved to PostgreSQL.');
            })
            .catch((err) => {
              toast(err instanceof Error ? err.message : 'Failed to start job', 'info');
            });
          return;
        }
        setShared((prev) => ({
          ...prev,
          bookings: prev.bookings.map((item) =>
            item.id === target ? { ...item, status: 'In Progress' } : item,
          ),
        }));
        toast('Job started. Record your field work as you go.');
        return;
      }
      if (type === 'confirm-booking') {
        const match = rawBookings.find((b) => b.bookingCode === target || b.id === target);
        if (authUser && match) {
          api
            .updateBookingStatus(match.id, 'CONFIRMED')
            .then(async () => {
              await refreshLiveData();
              toast('Booking confirmed in PostgreSQL.');
            })
            .catch((err) => {
              toast(err instanceof Error ? err.message : 'Failed to confirm booking', 'info');
            });
          return;
        }
        setShared((prev) => ({
          ...prev,
          bookings: prev.bookings.map((item) =>
            item.id === target
              ? {
                  ...item,
                  status: 'Confirmed',
                  operator: item.operator === 'Unassigned' ? 'Arjun Singh' : item.operator,
                }
              : item,
          ),
        }));
        toast('Booking confirmed and assignment shared with the operator.');
        return;
      }
      if (type === 'farmer-booking') {
        const equipmentName = target || 'Tractor + Rotavator';
        const newBooking: SharedBooking = {
          id: `BK-${Math.floor(Math.random() * 900 + 2400)}`,
          farmer: roleUsers.farmer.name,
          village: 'Boriavi',
          field: 'North Field',
          equipment: equipmentName,
          operator: 'Unassigned',
          date: '20 Mar 2024',
          time: 'Morning · 08:00 – 12:00',
          area: 4.5,
          amount: equipmentName.includes('Seed') ? 4050 : 12500,
          status: 'Pending',
          verified: false,
        };
        addBooking(newBooking);
        toast('Booking request sent. The rental team will confirm it shortly.');
        navigate('farmer-bookings');
        return;
      }
      toast(actionMessages[type] || 'Done — your change has been saved.');
    },
    [addBooking, authUser, navigate, rawBookings, refreshLiveData, toast],
  );

  const activeBookings = liveBookings && liveBookings.length > 0 ? liveBookings : shared.bookings;

  const sharedJobs: Job[] = activeBookings.map((item) => ({
    ...item,
    area: `${item.area} ac`,
    status: item.status === 'In Progress' ? 'In progress' : item.status,
    color: item.status === 'Scheduled' ? 'amber' : 'green',
  }));

  const normalizedAdminPage: PageKey =
    role === 'admin' && !(page in navPages) ? 'dashboard' : page;

  return (
    <AppContext.Provider
      value={{
        role,
        page: normalizedAdminPage,
        shared: liveBookings && liveBookings.length > 0 ? { ...shared, bookings: liveBookings } : shared,
        sharedJobs,
        bookingFilter,
        bookingSearch,
        equipmentFilter,
        timeRange,
        sidebarCollapsed,
        mobileMenuOpen,
        bookingModalOpen,
        roleSwitcherOpen,
        commandPaletteOpen,
        drawer,
        toasts,
        apiStatus,
        authUser,
        loginModalOpen,
        liveDashboard,
        liveFarmers,
        liveEquipment,
        liveInvoices,
        rawFarmers,
        rawEquipment,
        rawBookings,
        rawInvoices,
        villages,
        equipmentCategories,
        rentalServices,
        createModal,
        isLiveData: Boolean(authUser),
        syncing,
        setBookingFilter,
        setBookingSearch,
        setEquipmentFilter,
        setTimeRange,
        toggleSidebarCollapsed: () => setSidebarCollapsed((v) => !v),
        setMobileMenuOpen,
        setBookingModalOpen,
        setRoleSwitcherOpen,
        setCommandPaletteOpen,
        setLoginModalOpen,
        setCreateModal,
        login,
        logout,
        refreshLiveData,
        openDrawer,
        closeDrawer,
        navigate,
        switchRole,
        addBooking,
        toast,
        dismissToast,
        triggerAction,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used within AppProvider');
  }
  return ctx;
}
