import { apiRequestWithMeta } from './api';
import { formatDate, labelize } from './format';
import type {
  AnalyticsOverview,
  Booking,
  Equipment,
  Farmer,
  FuelLog,
  Invoice,
  Job,
  MaintenanceRecord,
  Payment,
  SparePart,
  ToolRental,
} from '@/types';

export type Period = 'today' | 'week' | 'season' | 'all';

interface PeriodRange {
  label: string;
  /** null means from the beginning */
  start: Date | null;
  end: Date;
}

export interface DashboardRecords {
  farmers: Farmer[];
  equipment: Equipment[];
  bookings: Booking[];
  jobs: Job[];
  invoices: Invoice[];
  payments: Payment[];
  fuel: FuelLog[];
  maintenance: MaintenanceRecord[];
  parts: SparePart[];
  rentals: ToolRental[];
}

/** Weeks start on Monday. Seasons: Kharif Jun-Oct, Rabi Nov-Mar, Zaid Apr-May */
export function getPeriodRange(period: Period, now = new Date()): PeriodRange {
  const year = now.getFullYear();
  const month = now.getMonth();
  const day = now.getDate();
  const endOf = (y: number, m: number, d: number) => new Date(y, m, d, 23, 59, 59, 999);

  if (period === 'today') return { label: 'Today', start: new Date(year, month, day), end: endOf(year, month, day) };
  if (period === 'week') {
    const monday = day - ((now.getDay() + 6) % 7);
    return { label: 'This week', start: new Date(year, month, monday), end: endOf(year, month, monday + 6) };
  }
  if (period === 'season') {
    if (month >= 5 && month <= 9) return { label: 'Kharif season', start: new Date(year, 5, 1), end: endOf(year, 9, 31) };
    if (month === 3 || month === 4) return { label: 'Zaid season', start: new Date(year, 3, 1), end: endOf(year, 4, 31) };
    const first = month >= 10 ? year : year - 1;
    return { label: 'Rabi season', start: new Date(first, 10, 1), end: endOf(first + 1, 2, 31) };
  }
  return { label: 'All time', start: null, end: endOf(year, month, day) };
}

export function describeRange({ label, start, end }: PeriodRange): string {
  if (!start) return label;
  const first = formatDate(start.toISOString());
  const last = formatDate(end.toISOString());
  return first === last ? `${label} (${first})` : `${label} (${first} – ${last})`;
}

/** The backend sends at most 500 rows at a time */
async function fetchAll<T>(path: string): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 1; ; page++) {
    const { data, totalCount } = await apiRequestWithMeta<T[]>(`${path}?page=${page}`);
    rows.push(...data);
    if (!data.length || rows.length >= (totalCount ?? 0)) return rows;
  }
}

export async function loadDashboardRecords(): Promise<DashboardRecords> {
  const [farmers, equipment, bookings, jobs, invoices, payments, fuel, maintenance, parts, rentals] = await Promise.all([
    fetchAll<Farmer>('/api/farmers'),
    fetchAll<Equipment>('/api/equipment'),
    fetchAll<Booking>('/api/bookings'),
    fetchAll<Job>('/api/jobs'),
    fetchAll<Invoice>('/api/invoices'),
    fetchAll<Payment>('/api/payments'),
    fetchAll<FuelLog>('/api/fuel-logs'),
    fetchAll<MaintenanceRecord>('/api/maintenance'),
    fetchAll<SparePart>('/api/spare-parts'),
    fetchAll<ToolRental>('/api/tools/rentals'),
  ]);
  return { farmers, equipment, bookings, jobs, invoices, payments, fuel, maintenance, parts, rentals };
}

function sumPaise<R>(rows: R[], amount: (row: R) => string | null | undefined): string {
  return String(rows.reduce((total, row) => total + Number(amount(row) ?? 0), 0));
}

/** Dashboard figures for a period. Stock, machine status and money owed are always as of now. */
export function buildOverview(records: DashboardRecords, period: Period, now = new Date()): AnalyticsOverview {
  const { farmers, equipment, bookings, jobs, invoices, payments, fuel, maintenance, parts, rentals } = records;
  const { start, end } = getPeriodRange(period, now);
  const inPeriod = (date: string | null | undefined) => {
    if (!start) return true;
    if (!date) return false;
    const d = new Date(date);
    return d >= start && d <= end;
  };

  const allDone = jobs.filter((j) => j.farmer_confirmed);
  const done = allDone.filter((j) => inPeriod(j.completed_at));
  const billed = invoices.filter((i) => inPeriod(i.created_at));
  const fuelLogs = fuel.filter((f) => inPeriod(f.filled_at));
  const repairs = maintenance.filter((m) => inPeriod(m.recorded_at));
  const periodBookings = bookings.filter((b) => inPeriod(b.start_at));

  const machineOfInvoice = new Map(jobs.filter((j) => j.invoice_id).map((j) => [j.invoice_id, j.equipment_id]));
  const countStatus = (status: string) => equipment.filter((e) => (e.effective_status ?? e.status) === status).length;
  const unpaid = invoices.filter((i) => Number(i.outstanding_paise) > 0);
  const lowStock = parts.filter((p) => p.is_low_stock);

  // Days so far, to show how busy each machine was
  const firstDay = start?.getTime() ?? Math.min(now.getTime(), ...allDone.map((j) => new Date(j.completed_at ?? now).getTime()));
  const midnight = (time: number | Date) => new Date(time).setHours(0, 0, 0, 0);
  const periodDays = Math.round((midnight(now) - midnight(firstDay)) / 86400000) + 1;

  const months = [5, 4, 3, 2, 1, 0].map((ago) => new Date(now.getFullYear(), now.getMonth() - ago, 1));
  const inMonth = (date: string, month: Date) => {
    const d = new Date(date);
    return d.getFullYear() === month.getFullYear() && d.getMonth() === month.getMonth();
  };

  return {
    farmer_count: farmers.length,
    equipment_count: equipment.length,
    active_booking_count: bookings.filter((b) => ['requested', 'confirmed', 'in_progress'].includes(b.status)).length,
    completed_job_count: done.length,
    available_equipment_count: countStatus('available'),
    rented_equipment_count: countStatus('rented'),
    maintenance_equipment_count: countStatus('maintenance'),
    retired_equipment_count: countStatus('retired'),
    fuel_expense_paise: sumPaise(fuelLogs, (f) => f.cost_paise),
    fuel_litres_total: String(fuelLogs.reduce((total, f) => total + Number(f.litres), 0)),
    maintenance_cost_paise: sumPaise(repairs, (m) => m.cost_paise),
    maintenance_alert_count: bookings.filter((b) => b.needs_rescheduling).length,
    low_stock_alert_count: lowStock.length,
    overdue_tool_count: rentals.filter((r) => r.is_overdue).length,
    bookings: (['requested', 'confirmed', 'in_progress', 'completed', 'cancelled'] as const).map((status) => ({
      status,
      count: periodBookings.filter((b) => b.status === status).length,
    })),
    billing: {
      billed_paise: sumPaise(billed, (i) => i.total_paise),
      collected_paise: sumPaise(payments.filter((p) => inPeriod(p.created_at)), (p) => p.amount_paise),
      outstanding_paise: sumPaise(unpaid, (i) => i.outstanding_paise),
    },
    period_days: periodDays,
    equipment_utilization: equipment
      .filter((e) => !e.is_small_tool)
      .map((e) => {
        const machineJobs = done.filter((j) => j.equipment_id === e.id);
        const revenue = sumPaise(billed.filter((i) => machineOfInvoice.get(i.id) === e.id), (i) => i.total_paise);
        const fuelCost = sumPaise(fuelLogs.filter((f) => f.equipment_id === e.id), (f) => f.cost_paise);
        const repairCost = sumPaise(repairs.filter((m) => m.equipment_id === e.id), (m) => m.cost_paise);
        return {
          id: e.id,
          name: e.name,
          category: e.category,
          status: e.status,
          engine_hours: e.engine_hours,
          jobs_completed: machineJobs.length,
          days_worked: new Set(machineJobs.map((j) => new Date(j.completed_at ?? now).toDateString())).size,
          hours_worked: String(machineJobs.reduce((total, j) => total + Number(j.billable_hours), 0)),
          revenue_paise: revenue,
          fuel_cost_paise: fuelCost,
          maintenance_cost_paise: repairCost,
          profit_paise: String(Number(revenue) - Number(fuelCost) - Number(repairCost)),
        };
      })
      .sort((a, b) => Number(b.profit_paise) - Number(a.profit_paise)),
    monthly_revenue: months.map((month) => ({
      label: month.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }),
      billed_paise: sumPaise(invoices.filter((i) => inMonth(i.created_at, month)), (i) => i.total_paise),
      collected_paise: sumPaise(payments.filter((p) => inMonth(p.created_at, month)), (p) => p.amount_paise),
      fuel_paise: sumPaise(fuel.filter((f) => inMonth(f.filled_at, month)), (f) => f.cost_paise),
      maintenance_paise: sumPaise(maintenance.filter((m) => inMonth(m.recorded_at, month)), (m) => m.cost_paise),
    })),
    village_dues: [...new Set(unpaid.map((i) => i.farmer_village ?? '—'))]
      .map((village) => ({
        village,
        outstanding_paise: sumPaise(unpaid.filter((i) => (i.farmer_village ?? '—') === village), (i) => i.outstanding_paise),
      }))
      .sort((a, b) => Number(b.outstanding_paise) - Number(a.outstanding_paise)),
    low_stock_parts: lowStock,
    service_due_equipment: equipment.filter(
      (e) => e.service_due_hours && Number(e.engine_hours) >= Number(e.service_due_hours),
    ),
  };
}

/** The dashboard numbers as a CSV file, which opens in Excel and Google Sheets */
export function buildReportCsv(data: AnalyticsOverview, period: Period, now = new Date()): string {
  const rupees = (paise: string) => Number(paise) / 100;
  const runningCost = rupees(data.fuel_expense_paise) + rupees(data.maintenance_cost_paise);
  const rows: (string | number)[][] = [
    ['Dharti Agri Rentals - Business Report'],
    ['Period', describeRange(getPeriodRange(period, now))],
    ['Prepared on', formatDate(now.toISOString())],
    [],
    ['Summary', 'Amount (₹)'],
    ['Billed', rupees(data.billing.billed_paise)],
    ['Collected', rupees(data.billing.collected_paise)],
    ['Diesel', rupees(data.fuel_expense_paise)],
    ['Service and repairs', rupees(data.maintenance_cost_paise)],
    ['Billed minus running cost', rupees(data.billing.billed_paise) - runningCost],
    ['Owed by farmers today', rupees(data.billing.outstanding_paise)],
    ['Completed jobs (count)', data.completed_job_count],
    [],
    ['Machine', 'Category', 'Jobs', 'Hours', `Days worked (of ${data.period_days})`, 'Income (₹)', 'Diesel (₹)', 'Repairs (₹)', 'Income minus cost (₹)'],
    ...data.equipment_utilization.map((e) => [
      e.name,
      labelize(e.category),
      e.jobs_completed,
      Number(Number(e.hours_worked).toFixed(2)),
      e.days_worked,
      rupees(e.revenue_paise),
      rupees(e.fuel_cost_paise),
      rupees(e.maintenance_cost_paise),
      rupees(e.profit_paise),
    ]),
    [],
    ['Village', 'Owed today (₹)'],
    ...data.village_dues.map((v) => [v.village, rupees(v.outstanding_paise)]),
  ];
  const cell = (value: string | number) => {
    if (typeof value === 'number') return String(value);
    // A name starting with = + - @ would run as a formula in Excel
    const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  return rows.map((row) => row.map(cell).join(',')).join('\r\n');
}
