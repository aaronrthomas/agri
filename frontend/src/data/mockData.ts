import type {
  Activity,
  AdminPageKey,
  Equipment,
  Farmer,
  Invoice,
  Job,
  RoleKey,
  RoleUser,
  SharedState,
} from '@/types';

export const sharedSeed: SharedState = {
  bookings: [
    {
      id: 'BK-2481',
      farmer: 'Ramesh Patel',
      village: 'Boriavi',
      field: 'North Field',
      equipment: 'Mahindra 575 DI',
      operator: 'Arjun Singh',
      date: '18 Mar 2024',
      time: '08:30 – 11:30',
      area: 6.5,
      amount: 12500,
      status: 'In Progress',
      verified: false,
    },
    {
      id: 'BK-2482',
      farmer: 'Meena Desai',
      village: 'Vaso',
      field: 'Canal Road Field',
      equipment: 'Sonalika Seed Drill',
      operator: 'Rakesh Kumar',
      date: '18 Mar 2024',
      time: '09:00 – 12:00',
      area: 4.2,
      amount: 8900,
      status: 'In Progress',
      verified: false,
    },
    {
      id: 'BK-2483',
      farmer: 'Suresh Thakor',
      village: 'Nadiad',
      field: 'East Plot',
      equipment: 'New Holland Combine',
      operator: 'Vikram Solanki',
      date: '18 Mar 2024',
      time: '13:30 – 17:00',
      area: 12,
      amount: 24000,
      status: 'Scheduled',
      verified: false,
    },
  ],
  notifications: [],
};

export const roleUsers: Record<RoleKey, RoleUser> = {
  admin: {
    label: 'Admin',
    name: 'Administrator',
    initials: 'AS',
    email: 'admin@dhartiagri.in',
    workspace: 'Dharti Agri Rentals',
    subtitle: 'Operations workspace',
  },
  operator: {
    label: 'Operator',
    name: 'Arjun Singh',
    initials: 'AS',
    email: 'arjun@dhartiagri.in',
    workspace: 'Field operations',
    subtitle: 'Operator workspace',
  },
  farmer: {
    label: 'Farmer',
    name: 'Ramesh Patel',
    initials: 'RP',
    email: '+91 98251 44210',
    workspace: 'My KrishiFleet',
    subtitle: 'Farmer account',
  },
};

export const navPages: Record<AdminPageKey, string> = {
  dashboard: 'Dashboard',
  bookings: 'Bookings',
  schedule: 'Schedule & Allocation',
  'active-jobs': 'Active Jobs',
  'job-history': 'Job History',
  farmers: 'Farmers',
  equipment: 'Equipment & Fleet',
  operators: 'Operators',
  fields: 'Field Management',
  invoices: 'Invoices',
  payments: 'Payments',
  khata: 'Digital Khata',
  maintenance: 'Maintenance',
  fuel: 'Fuel Tracking',
  inventory: 'Inventory',
  analytics: 'Analytics & Reports',
  notifications: 'Notifications',
  settings: 'Settings',
};

export const farmers: Farmer[] = [
  { id: 'F-1042', name: 'Ramesh Patel', initials: 'RP', phone: '+91 98251 44210', village: 'Boriavi', fields: 3, bookings: 18, balance: 12400, status: 'Active' },
  { id: 'F-0876', name: 'Meena Desai', initials: 'MD', phone: '+91 98791 22045', village: 'Vaso', fields: 2, bookings: 12, balance: 6800, status: 'Active' },
  { id: 'F-1164', name: 'Suresh Thakor', initials: 'ST', phone: '+91 98980 76122', village: 'Nadiad', fields: 5, bookings: 24, balance: 0, status: 'Active' },
  { id: 'F-0931', name: 'Kiranben Solanki', initials: 'KS', phone: '+91 97244 15038', village: 'Piplag', fields: 1, bookings: 7, balance: 3200, status: 'Active' },
  { id: 'F-1207', name: 'Mahesh Parmar', initials: 'MP', phone: '+91 99045 90217', village: 'Dabhan', fields: 4, bookings: 16, balance: 0, status: 'Active' },
  { id: 'F-1019', name: 'Jignesh Rathod', initials: 'JR', phone: '+91 98258 66100', village: 'Boriavi', fields: 2, bookings: 9, balance: 4500, status: 'Payment due' },
];

export const equipmentList: Equipment[] = [
  { id: 'TR-08', name: 'Mahindra 575 DI', type: 'Tractor', model: '575 DI XP Plus', reg: 'GJ-07-AB-4821', status: 'Available', operator: '—', hours: '1,248 hrs', last: '12 Mar 2024', due: '12 Jun 2024', revenue: '₹4.82L', utilization: '78%' },
  { id: 'TR-05', name: 'John Deere 5310', type: 'Tractor', model: '5310 Trem IV', reg: 'GJ-07-CD-2190', status: 'In Use', operator: 'Arjun Singh', hours: '1,876 hrs', last: '04 Mar 2024', due: '04 Jun 2024', revenue: '₹5.61L', utilization: '86%' },
  { id: 'SD-03', name: 'Sonalika Seed Drill', type: 'Seed Drill', model: 'SLX 11 Tyne', reg: 'GJ-07-SD-0038', status: 'Available', operator: '—', hours: '542 hrs', last: '18 Feb 2024', due: '18 Aug 2024', revenue: '₹2.14L', utilization: '61%' },
  { id: 'CH-02', name: 'New Holland Combine', type: 'Combine Harvester', model: 'TC5.30', reg: 'GJ-07-CH-0002', status: 'Maintenance Due', operator: 'Vikram Solanki', hours: '2,965 hrs', last: '11 Jan 2024', due: '20 Mar 2024', revenue: '₹8.92L', utilization: '92%' },
  { id: 'SR-01', name: 'Kartar Straw Reaper', type: 'Straw Reaper', model: 'KSR 710', reg: 'GJ-07-SR-0011', status: 'Under Repair', operator: '—', hours: '1,102 hrs', last: '02 Mar 2024', due: '—', revenue: '₹1.76L', utilization: '43%' },
];

export const jobs: Job[] = [
  { id: 'JOB-2481', farmer: 'Ramesh Patel', village: 'Boriavi', equipment: 'Mahindra 575 DI', operator: 'Arjun Singh', time: '08:30 – 11:30', area: '6.5 ac', status: 'In progress', color: 'green' },
  { id: 'JOB-2482', farmer: 'Meena Desai', village: 'Vaso', equipment: 'Sonalika Seed Drill', operator: 'Rakesh Kumar', time: '09:00 – 12:00', area: '4.2 ac', status: 'In progress', color: 'green' },
  { id: 'JOB-2483', farmer: 'Suresh Thakor', village: 'Nadiad', equipment: 'New Holland Combine', operator: 'Vikram Solanki', time: '13:30 – 17:00', area: '12 ac', status: 'Scheduled', color: 'amber' },
  { id: 'JOB-2484', farmer: 'Kiranben Solanki', village: 'Piplag', equipment: 'John Deere 5310', operator: 'Mohan Yadav', time: '14:00 – 16:30', area: '5 ac', status: 'Scheduled', color: 'amber' },
];

export const activities: Activity[] = [
  { icon: 'calendar-plus', tone: 'blue', title: 'New booking created', detail: 'Ramesh Patel · Mahindra 575 DI', time: '12 min ago' },
  { icon: 'banknote', tone: 'green', title: 'Payment received', detail: '₹18,500 from Suresh Thakor', time: '38 min ago' },
  { icon: 'clipboard-check', tone: 'purple', title: 'Job marked completed', detail: 'JOB-2478 · Vaso village', time: '1 hr ago' },
  { icon: 'wrench', tone: 'amber', title: 'Maintenance reminder', detail: 'New Holland Combine · due in 2 days', time: '2 hrs ago' },
];

export const invoices: Invoice[] = [
  { id: 'INV-240318', farmer: 'Ramesh Patel', job: 'JOB-2481', amount: 12500, status: 'Pay after harvest', date: '18 Mar 2024' },
  { id: 'INV-240317', farmer: 'Meena Desai', job: 'JOB-2482', amount: 8900, status: 'Partially paid', date: '18 Mar 2024' },
  { id: 'INV-240316', farmer: 'Suresh Thakor', job: 'JOB-2478', amount: 18500, status: 'Paid', date: '17 Mar 2024' },
  { id: 'INV-240315', farmer: 'Kiranben Solanki', job: 'JOB-2477', amount: 7200, status: 'Pending', date: '16 Mar 2024' },
];

export const genericPageConfigs: Record<string, [string, string, string, string]> = {
  'active-jobs': ['Active Jobs', 'Keep a live eye on work in the field.', 'radio', '4 active jobs'],
  'job-history': ['Job History', 'Every completed job, verified and accounted for.', 'clipboard-check', '1,842 completed'],
  operators: ['Operators', 'Allocate your team and track performance.', 'user-round-cog', '10 operators'],
  fields: ['Field Management', 'A clear map of every registered field.', 'map', '2,846 fields'],
  maintenance: ['Maintenance', 'Keep the fleet reliable with planned service.', 'wrench', '3 alerts'],
  fuel: ['Fuel Tracking', 'Track diesel usage and operating efficiency.', 'fuel', '1,840 L this month'],
  inventory: ['Inventory', 'Small tools, parts and checkout records.', 'boxes', '84 items'],
  notifications: ['Notifications', 'Stay on top of what needs your attention.', 'bell', '5 unread'],
  settings: ['Settings', 'Manage workspace preferences and team access.', 'settings-2', 'Workspace settings'],
};

export function formatMoney(value: number): string {
  return `₹${Number(value).toLocaleString('en-IN')}`;
}

export function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .join('');
}
