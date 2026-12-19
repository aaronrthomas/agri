export type RoleKey = 'admin' | 'operator' | 'farmer';

export type AdminPageKey =
  | 'dashboard'
  | 'bookings'
  | 'schedule'
  | 'active-jobs'
  | 'job-history'
  | 'farmers'
  | 'equipment'
  | 'operators'
  | 'fields'
  | 'invoices'
  | 'payments'
  | 'khata'
  | 'maintenance'
  | 'fuel'
  | 'inventory'
  | 'analytics'
  | 'notifications'
  | 'settings';

export type OperatorPageKey =
  | 'operator-home'
  | 'operator-jobs'
  | 'operator-history'
  | 'operator-profile';

export type FarmerPageKey =
  | 'farmer-home'
  | 'farmer-book'
  | 'farmer-bookings'
  | 'farmer-fields'
  | 'farmer-payments'
  | 'farmer-profile';

export type PageKey = AdminPageKey | OperatorPageKey | FarmerPageKey;

export type TimeRange = 'This week' | 'This month' | 'This year';

export interface SharedBooking {
  id: string;
  farmer: string;
  village: string;
  field: string;
  equipment: string;
  operator: string;
  date: string;
  time: string;
  area: number;
  amount: number;
  status: string;
  verified: boolean;
}

export interface SharedState {
  bookings: SharedBooking[];
  notifications: Array<Record<string, unknown>>;
}

export interface RoleUser {
  label: string;
  name: string;
  initials: string;
  email: string;
  workspace: string;
  subtitle: string;
}

export interface Farmer {
  id: string;
  name: string;
  initials: string;
  phone: string;
  village: string;
  fields: number;
  bookings: number;
  balance: number;
  status: string;
}

export interface Equipment {
  id: string;
  name: string;
  type: string;
  model: string;
  reg: string;
  status: string;
  operator: string;
  hours: string;
  last: string;
  due: string;
  revenue: string;
  utilization: string;
}

export interface Job {
  id: string;
  farmer: string;
  village: string;
  field?: string;
  equipment: string;
  operator: string;
  time: string;
  area: string;
  status: string;
  color: string;
  date?: string;
  amount?: number;
}

export interface Activity {
  icon: string;
  tone: 'blue' | 'green' | 'purple' | 'amber';
  title: string;
  detail: string;
  time: string;
}

export interface Invoice {
  id: string;
  farmer: string;
  job: string;
  amount: number;
  status: string;
  date: string;
}

export interface ToastItem {
  id: number;
  message: string;
  tone: 'success' | 'info';
}

export interface DrawerState {
  type: 'farmer' | 'equipment' | 'invoice' | 'booking';
  id: string;
}
