'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Users,
  Tractor,
  CalendarRange,
  ClipboardCheck,
  CheckCircle2,
  Wrench,
  IndianRupee,
  Wallet,
  Fuel,
  AlertTriangle,
  PackageOpen,
  RefreshCw,
  ArrowRight,
  Clock,
  Download,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { ApiError } from '@/lib/api';
import { useLiveRefresh } from '@/lib/useLiveRefresh';
import { formatINR, labelize, formatDateTime, toLocalDateTimeInput } from '@/lib/format';
import {
  buildOverview,
  buildReportCsv,
  describeRange,
  getPeriodRange,
  loadDashboardRecords,
  type DashboardRecords,
  type Period,
} from '@/lib/overview';
import { useAuth } from '@/context/AuthContext';
import {
  PageHeader,
  Card,
  StatCard,
  StatusBadge,
  LoadingState,
  ErrorState,
  btnPrimary,
  btnSecondary,
} from '@/components/ui';

const FLEET_COLORS = ['#16a34a', '#0284c7', '#e11d48', '#64748b'];
const BOOKING_COLORS: Record<string, string> = {
  requested: '#f59e0b',
  confirmed: '#16a34a',
  in_progress: '#0284c7',
  completed: '#0f766e',
  cancelled: '#94a3b8',
};

const PERIODS: { value: Period; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This Week' },
  { value: 'season', label: 'This Season' },
  { value: 'all', label: 'All Time' },
];

export default function DashboardPage() {
  const { isManager } = useAuth();
  const [records, setRecords] = useState<DashboardRecords | null>(null);
  const [period, setPeriod] = useState<Period>('season');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // A silent load keeps the current figures on screen while new ones arrive
  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      setRecords(await loadDashboardRecords());
      setError(null);
    } catch (err) {
      if (!silent) setError(err instanceof ApiError ? err.message : 'Failed to load dashboard analytics');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  const data = useMemo(() => (records ? buildOverview(records, period) : null), [records, period]);

  useEffect(() => {
    if (isManager) load();
    else setLoading(false);
  }, [isManager, load]);

  // Every refresh is ten requests, so once a minute; changes made in the app show at once
  useLiveRefresh(() => load(true), { intervalMs: 60000, enabled: isManager });

  if (!isManager) {
    return (
      <Card className="p-8 text-center">
        <h2 className="text-lg font-semibold text-slate-900">Dashboard Restricted</h2>
        <p className="text-sm text-slate-500 mt-1">
          Analytics overview is available to owners and managers.
        </p>
        <Link href="/bookings" className={`${btnSecondary} mt-4`}>
          Go to Bookings
        </Link>
      </Card>
    );
  }

  if (loading) return <LoadingState label="Loading Dharti Agri Rentals analytics..." />;
  if (error) return <ErrorState message={error} onRetry={() => load()} />;
  if (!records || !data) return null;

  const alerts = records.bookings.filter((b) => b.needs_rescheduling);
  const range = getPeriodRange(period);

  const downloadReport = () => {
    // The first character tells Excel the file is UTF-8, so ₹ shows correctly
    const url = URL.createObjectURL(new Blob(['\uFEFF' + buildReportCsv(data, period)], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `dharti-report-${period}-${toLocalDateTimeInput(new Date()).slice(0, 10)}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const monthlyChartData = data.monthly_revenue.map((m) => ({
    label: m.label,
    Billed: Math.round(Number(m.billed_paise) / 100),
    Collected: Math.round(Number(m.collected_paise) / 100),
    Fuel: Math.round(Number(m.fuel_paise) / 100),
    Maintenance: Math.round(Number(m.maintenance_paise) / 100),
  }));

  const fleetChartData = [
    { name: 'Available', value: data.available_equipment_count },
    { name: 'Rented', value: data.rented_equipment_count },
    { name: 'Maintenance', value: data.maintenance_equipment_count },
    { name: 'Retired', value: data.retired_equipment_count },
  ].filter((x) => x.value > 0);

  const bookingChartData = data.bookings.map((b) => ({
    name: labelize(b.status),
    status: b.status,
    count: b.count,
  }));

  const villageChartData = data.village_dues.slice(0, 8).map((v) => ({
    village: v.village,
    Outstanding: Math.round(Number(v.outstanding_paise) / 100),
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        subtitle="Live operational metrics, fleet status, billing and alerts for Dharti Agri Rentals"
        actions={
          <>
            <Link href="/manager-dashboard" className={btnSecondary}>
              Manager Hub
            </Link>
            <Link href="/operator-dashboard" className={btnSecondary}>
              Operator Hub
            </Link>
            <button type="button" onClick={() => load()} className={btnSecondary}>
              <RefreshCw className="w-4 h-4" />
              Refresh
            </button>
            <button type="button" onClick={downloadReport} className={btnPrimary}>
              <Download className="w-4 h-4" />
              Download Report
            </button>
          </>
        }
      />

      {/* Results for the chosen period */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold text-slate-900">{describeRange(range)}</h2>
        <div role="group" aria-label="Period" className="flex rounded-full border border-slate-200 bg-slate-50 p-1">
          {PERIODS.map((p) => (
            <button
              key={p.value}
              type="button"
              aria-pressed={period === p.value}
              onClick={() => setPeriod(p.value)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                period === p.value ? 'bg-[#a3e635] text-[#0c1116]' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Revenue"
          value={formatINR(data.billing.billed_paise, true)}
          icon={IndianRupee}
          tone="green"
          hint={`${formatINR(data.billing.collected_paise, true)} collected`}
        />
        <StatCard
          label="Completed Jobs"
          value={data.completed_job_count}
          icon={ClipboardCheck}
          tone="green"
          hint="Verified field work records"
        />
        <StatCard
          label="Fuel Expenses"
          value={formatINR(data.fuel_expense_paise, true)}
          icon={Fuel}
          tone="amber"
          hint={`${Number(data.fuel_litres_total).toFixed(1)} L recorded`}
        />
        <StatCard
          label="Maintenance Cost"
          value={formatINR(data.maintenance_cost_paise, true)}
          icon={Wrench}
          tone="slate"
          hint="Services, breakdowns & repairs"
        />
      </div>

      {/* The business right now, whatever the period */}
      <h2 className="font-semibold text-slate-900">Right now</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Outstanding Payments"
          value={formatINR(data.billing.outstanding_paise, true)}
          icon={Wallet}
          tone={Number(data.billing.outstanding_paise) > 0 ? 'amber' : 'green'}
          hint="Unpaid & partial invoice balance"
        />
        <StatCard
          label="Active Bookings"
          value={data.active_booking_count}
          icon={CalendarRange}
          tone="blue"
          hint="Requested, confirmed & in progress"
        />
        <StatCard
          label="Available Equipment"
          value={data.available_equipment_count}
          icon={CheckCircle2}
          tone="green"
          hint="Ready for immediate dispatch"
        />
        <StatCard
          label="Under Maintenance"
          value={data.maintenance_equipment_count}
          icon={Wrench}
          tone={data.maintenance_equipment_count > 0 ? 'red' : 'slate'}
          hint={`${data.maintenance_alert_count} booking alert${data.maintenance_alert_count === 1 ? '' : 's'}`}
        />
        <StatCard label="Total Farmers" value={data.farmer_count} icon={Users} tone="green" hint="Registered customers" />
        <StatCard
          label="Total Equipment"
          value={data.equipment_count}
          icon={Tractor}
          tone="green"
          hint={`${data.available_equipment_count} available · ${data.rented_equipment_count} rented`}
        />
        <StatCard
          label="Maintenance Alerts"
          value={data.maintenance_alert_count}
          icon={AlertTriangle}
          tone={data.maintenance_alert_count > 0 ? 'red' : 'green'}
          hint={data.overdue_tool_count > 0 ? `+ ${data.overdue_tool_count} overdue tool(s)` : 'No overdue tools'}
        />
        <StatCard
          label="Low-Stock Alerts"
          value={data.low_stock_alert_count}
          icon={PackageOpen}
          tone={data.low_stock_alert_count > 0 ? 'amber' : 'green'}
          hint="Parts at or below reorder level"
        />
      </div>

      {/* Alert Banners */}
      {(alerts.length > 0 || data.low_stock_parts.length > 0 || data.service_due_equipment.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {alerts.length > 0 && (
            <Card className="p-5 border-rose-200 bg-rose-50/40">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2 text-rose-800">
                  <AlertTriangle className="w-4 h-4" />
                  <h2 className="font-semibold text-sm">Maintenance Rescheduling Alerts ({alerts.length})</h2>
                </div>
                <Link href="/maintenance" className="text-xs font-medium text-rose-700 hover:underline inline-flex items-center gap-1">
                  Resolve <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
              <div className="space-y-2">
                {alerts.slice(0, 4).map((bk) => (
                  <div key={bk.id} className="flex items-center justify-between gap-3 bg-white rounded-xl border border-rose-100 px-3.5 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">
                        {bk.code} · {bk.equipment_name}
                      </p>
                      <p className="text-slate-500 truncate">
                        {bk.farmer_name} ({bk.farmer_village}) · {formatDateTime(bk.start_at)}
                      </p>
                    </div>
                    <StatusBadge status="overdue" label="Needs Reschedule" />
                  </div>
                ))}
              </div>
            </Card>
          )}

          {(data.low_stock_parts.length > 0 || data.service_due_equipment.length > 0) && (
            <Card className="p-5 border-amber-200 bg-amber-50/40">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2 text-amber-900">
                  <PackageOpen className="w-4 h-4" />
                  <h2 className="font-semibold text-sm">
                    Inventory &amp; Service Reminders ({data.low_stock_parts.length + data.service_due_equipment.length})
                  </h2>
                </div>
                <Link href="/inventory" className="text-xs font-medium text-amber-800 hover:underline inline-flex items-center gap-1">
                  Open Inventory <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
              <div className="space-y-2">
                {data.service_due_equipment.slice(0, 2).map((eq) => (
                  <div key={`svc-${eq.id}`} className="flex items-center justify-between gap-3 bg-white rounded-xl border border-amber-100 px-3.5 py-2.5 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">{eq.name}</p>
                        <p className="text-slate-500">{eq.engine_hours} hrs (due at {eq.service_due_hours} hrs)</p>
                      </div>
                    </div>
                    <StatusBadge status="warning" label="Service Due" />
                  </div>
                ))}
                {data.low_stock_parts.slice(0, 4).map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-3 bg-white rounded-xl border border-amber-100 px-3.5 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">{p.name}</p>
                      <p className="text-slate-500">
                        Stock: {p.quantity} {p.unit || 'pcs'} (reorder at {p.reorder_level})
                      </p>
                    </div>
                    <StatusBadge status="low_stock" label="Low Stock" />
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card className="p-5 lg:col-span-2">
          <div className="mb-4">
            <h2 className="font-semibold text-slate-900">Revenue vs Operating Costs (Last 6 Months)</h2>
            <p className="text-xs text-slate-500">Amounts in Indian Rupees (₹)</p>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyChartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8e4" />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 12, fill: '#64748b' }} tickFormatter={(v) => `₹${v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v}`} />
                <Tooltip formatter={(val: number) => [`₹${val.toLocaleString('en-IN')}`, '']} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Billed" fill="#15803d" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Collected" fill="#22c55e" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Fuel" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Maintenance" fill="#e11d48" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <div className="mb-4">
            <h2 className="font-semibold text-slate-900">Fleet Status Distribution</h2>
            <p className="text-xs text-slate-500">Live availability across {data.equipment_count} machines</p>
          </div>
          {fleetChartData.length === 0 ? (
            <div className="h-72 flex items-center justify-center text-sm text-slate-400">No equipment registered</div>
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={fleetChartData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="48%"
                    innerRadius={55}
                    outerRadius={88}
                    paddingAngle={3}
                  >
                    {fleetChartData.map((_, i) => (
                      <Cell key={i} fill={FLEET_COLORS[i % FLEET_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="p-5">
          <div className="mb-4">
            <h2 className="font-semibold text-slate-900">Booking Status Breakdown</h2>
            <p className="text-xs text-slate-500">{range.label}: bookings by start date and stage</p>
          </div>
          {bookingChartData.every((b) => b.count === 0) ? (
            <div className="h-60 flex items-center justify-center text-sm text-slate-400">No bookings in this period</div>
          ) : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={bookingChartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8e4" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748b' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                  <Tooltip />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                    {bookingChartData.map((entry, idx) => (
                      <Cell key={idx} fill={BOOKING_COLORS[entry.status] || '#15803d'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card className="p-5">
          <div className="mb-4">
            <h2 className="font-semibold text-slate-900">Money Owed by Village (Today)</h2>
            <p className="text-xs text-slate-500">The 8 villages that owe the most (₹). The report lists all of them.</p>
          </div>
          {villageChartData.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-sm text-emerald-700 font-medium">
              All invoices are fully settled!
            </div>
          ) : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={villageChartData} layout="vertical" margin={{ top: 4, right: 16, left: 12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8e4" />
                  <XAxis type="number" tick={{ fontSize: 12, fill: '#64748b' }} tickFormatter={(v) => `₹${v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v}`} />
                  <YAxis type="category" dataKey="village" width={90} tick={{ fontSize: 12, fill: '#334155' }} />
                  <Tooltip formatter={(val: number) => [`₹${val.toLocaleString('en-IN')}`, 'Outstanding']} />
                  <Bar dataKey="Outstanding" fill="#f59e0b" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      {/* Equipment Utilization Table */}
      <Card className="overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="font-semibold text-slate-900">Income and Cost per Machine</h2>
            <p className="text-xs text-slate-500">{range.label}: what each machine earned, what it cost in diesel and repairs, and how busy it was</p>
          </div>
          <Link href="/equipment" className="text-xs font-medium text-emerald-700 hover:underline">
            Manage Fleet
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50/80 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                <th className="px-6 py-3">Machine</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Jobs</th>
                <th className="px-4 py-3 text-right">Hours</th>
                <th className="px-4 py-3 text-right">Days Worked</th>
                <th className="px-4 py-3 text-right">Income</th>
                <th className="px-4 py-3 text-right">Diesel</th>
                <th className="px-4 py-3 text-right">Repairs</th>
                <th className="px-6 py-3 text-right">Income − Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.equipment_utilization.map((eq) => (
                <tr key={eq.id} className="hover:bg-emerald-50/30">
                  <td className="px-6 py-3 font-medium text-slate-900">
                    {eq.name}
                    <p className="text-xs font-normal text-slate-500">{Number(eq.engine_hours).toFixed(1)} engine hrs</p>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{labelize(eq.category)}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={eq.status} />
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-slate-700">{eq.jobs_completed}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-slate-700">{Number(eq.hours_worked).toFixed(1)}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                    {eq.days_worked === 0 ? (
                      <StatusBadge status="inactive" label="Idle" />
                    ) : (
                      `${eq.days_worked} of ${data.period_days}`
                    )}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-slate-700">{formatINR(eq.revenue_paise, true)}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-slate-700">{formatINR(eq.fuel_cost_paise, true)}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-slate-700">{formatINR(eq.maintenance_cost_paise, true)}</td>
                  <td
                    className={`px-6 py-3 text-right tabular-nums font-medium ${
                      Number(eq.profit_paise) < 0 ? 'text-rose-700' : 'text-emerald-700'
                    }`}
                  >
                    {formatINR(eq.profit_paise, true)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
