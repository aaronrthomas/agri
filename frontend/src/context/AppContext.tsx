'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { navPages, roleUsers, sharedSeed } from '@/data/mockData';
import type {
  DrawerState,
  Job,
  PageKey,
  RoleKey,
  SharedBooking,
  SharedState,
  TimeRange,
  ToastItem,
} from '@/types';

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

  setBookingFilter: (value: string) => void;
  setBookingSearch: (value: string) => void;
  setEquipmentFilter: (value: string) => void;
  setTimeRange: (value: TimeRange) => void;
  toggleSidebarCollapsed: () => void;
  setMobileMenuOpen: (open: boolean) => void;
  setBookingModalOpen: (open: boolean) => void;
  setRoleSwitcherOpen: (open: boolean) => void;
  setCommandPaletteOpen: (open: boolean) => void;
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
        setBookingModalOpen(true);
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
    [addBooking, navigate, toast],
  );

  const sharedJobs: Job[] = shared.bookings.map((item) => ({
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
        shared,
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
        setBookingFilter,
        setBookingSearch,
        setEquipmentFilter,
        setTimeRange,
        toggleSidebarCollapsed: () => setSidebarCollapsed((v) => !v),
        setMobileMenuOpen,
        setBookingModalOpen,
        setRoleSwitcherOpen,
        setCommandPaletteOpen,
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
