'use client';

import React, { useCallback, useEffect, useState } from 'react';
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
import { apiRequest, ApiError } from '@/lib/api';
import { useLiveRefresh } from '@/lib/useLiveRefresh';
import { formatINR, labelize, formatDateTime } from '@/lib/format';
import { useAuth } from '@/context/AuthContext';
import type { AnalyticsOverview, Booking } from '@/types';
import {
  PageHeader,
  Card,
  StatCard,
  StatusBadge,
  LoadingState,
  ErrorState,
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

export default function DashboardPage() {
  const { isManager } = useAuth();
  const [data, setData] = useState<AnalyticsOverview | null>(null);
  const [alerts, setAlerts] = useState<Booking[]>([]);
  const [period, setPeriod] = useState<'ALL' | 'TODAY' | 'WEEK' | 'SEASON'>('ALL');
  const [periodStats, setPeriodStats] = useState<{
    financials?: {
      totalRevenue?: number;
      totalCollected?: number;
      totalOutstandingDues?: number;
      fuelExpenses?: number;
      maintenanceExpenses?: number;
      netProfit?: number;
    };
    bookings?: { pending?: number; completed?: number; total?: number };
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = period === 'ALL' ? '' : `?preset=${period}`;
      const [overview, mntAlerts, stats] = await Promise.all([
        apiRequest<AnalyticsOverview>('/api/analytics/overview'),
        apiRequest<Booking[]>('/api/alerts/maintenance'),
        apiRequest<Record<string, unknown>>(`/api/dashboard/stats${qs}`).catch(() => null),
      ]);
      setData(overview);
      setAlerts(mntAlerts);
      setPeriodStats(stats as typeof periodStats);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load dashboard analytics');
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    if (isManager) load();
    else setLoading(false);
  }, [isManager, load]);

  useLiveRefresh(() => {
    if (isManager) load();
  }, { intervalMs: 20000, enabled: isManager });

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
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data) return null;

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

  const villageChartData = data.village_dues.map((v) => ({
    village: v.village,
    Outstanding: Math.round(Number(v.outstanding_paise) / 100),
  }));

  const downloadReportCsv = () => {
    const fin = periodStats?.financials;
    const rows: string[][] = [
      ['Dharti Agri Rentals Report', `Period: ${period}`, `Generated: ${new Date().toISOString()}`],
      [],
      ['Metric', 'Value'],
      ['Total Farmers', String(data.farmer_count)],
      ['Total Equipment', String(data.equipment_count)],
      ['Active Bookings', String(data.active_booking_count)],
      ['Completed Jobs', String(periodStats?.bookings?.completed ?? data.completed_job_count)],
      ['Total Billed (INR)', String(fin?.totalRevenue ?? (Number(data.billing.billed_paise) / 100).toFixed(2))],
      ['Total Collected (INR)', String(fin?.totalCollected ?? (Number(data.billing.collected_paise) / 100).toFixed(2))],
      ['Outstanding Dues (INR)', String(fin?.totalOutstandingDues ?? (Number(data.billing.outstanding_paise) / 100).toFixed(2))],
      ['Fuel Expense (INR)', String(fin?.fuelExpenses ?? (Number(data.fuel_expense_paise) / 100).toFixed(2))],
      ['Maintenance Cost (INR)', String(fin?.maintenanceExpenses ?? (Number(data.maintenance_cost_paise) / 100).toFixed(2))],
      [],
      ['Village Dues', 'Outstanding (INR)'],
      ...data.village_dues.map((v) => [v.village, (Number(v.outstanding_paise) / 100).toFixed(2)]),
      [],
      ['Equipment Utilization', 'Revenue (INR)', 'Hours'],
      ...data.equipment_utilization.map((e) => [
        e.name,
        (Number((e as unknown as { revenue_paise?: string | number }).revenue_paise ?? 0) / 100).toFixed(2),
        String((e as unknown as { hours?: string | number }).hours ?? 0),
      ]),
    ];
    const csv = rows
      .map((r) => r.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dharti-report-${period.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        subtitle="Live operational metrics, fleet status, billing and alerts for Dharti Agri Rentals"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 text-xs font-medium">
              {(['ALL', 'TODAY', 'WEEK', 'SEASON'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriod(p)}
                  className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                    period === p ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {p === 'ALL' ? 'All Time' : p === 'TODAY' ? 'Today' : p === 'WEEK' ? 'This Week' : 'This Season'}
                </button>
              ))}
            </div>
            <Link href="/manager-dashboard" className={btnSecondary}>
              Manager Hub
            </Link>
            <Link href="/operator-dashboard" className={btnSecondary}>
              Operator Hub
            </Link>
            <button type="button" onClick={downloadReportCsv} className={btnSecondary}>
              <Download className="w-4 h-4" />
              Export CSV
            </button>
            <button type="button" onClick={load} className={btnSecondary}>
              <RefreshCw className="w-4 h-4" />
              Refresh
            </button>
          </div>
        }
      />

      {period !== 'ALL' && periodStats?.financials && (
        <Card className="px-5 py-3.5 bg-emerald-50/70 border-emerald-200">
          <div className="flex flex-wrap items-center gap-6 text-xs text-emerald-950">
            <span className="font-semibold uppercase tracking-wider text-emerald-800">
              {period === 'TODAY' ? 'Today' : period === 'WEEK' ? 'This Week' : 'This Season'} Summary
            </span>
            <span>Revenue: <strong>₹{Number(periodStats.financials.totalRevenue ?? 0).toFixed(2)}</strong></span>
            <span>Collected: <strong>₹{Number(periodStats.financials.totalCollected ?? 0).toFixed(2)}</strong></span>
            <span>Outstanding: <strong>₹{Number(periodStats.financials.totalOutstandingDues ?? 0).toFixed(2)}</strong></span>
            <span>Fuel: <strong>₹{Number(periodStats.financials.fuelExpenses ?? 0).toFixed(2)}</strong></span>
            <span>Maintenance: <strong>₹{Number(periodStats.financials.maintenanceExpenses ?? 0).toFixed(2)}</strong></span>
          </div>
        </Card>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Farmers" value={data.farmer_count} icon={Users} tone="green" hint="Registered customers" />
        <StatCard
          label="Total Equipment"
          value={data.equipment_count}
          icon={Tractor}
          tone="green"
          hint={`${data.available_equipment_count} available · ${data.rented_equipment_count} rented`}
        />
        <StatCard
          label="Active Bookings"
          value={data.active_booking_count}
          icon={CalendarRange}
          tone="blue"
          hint="Requested, confirmed & in progress"
        />
        <StatCard
          label="Completed Jobs"
          value={data.completed_job_count}
          icon={ClipboardCheck}
          tone="green"
          hint="Verified field work records"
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
        <StatCard
          label="Total Revenue"
          value={formatINR(data.billing.billed_paise, true)}
          icon={IndianRupee}
          tone="green"
          hint={`${formatINR(data.billing.collected_paise, true)} collected`}
        />
        <StatCard
          label="Outstanding Payments"
          value={formatINR(data.billing.outstanding_paise, true)}
          icon={Wallet}
          tone={Number(data.billing.outstanding_paise) > 0 ? 'amber' : 'green'}
          hint="Unpaid & partial invoice balance"
        />
      </div>

      {/* Secondary Operational KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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
            <p className="text-xs text-slate-500">All-time rental requests by workflow stage</p>
          </div>
          {bookingChartData.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-sm text-slate-400">No bookings yet</div>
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
            <h2 className="font-semibold text-slate-900">Village-wise Outstanding Dues</h2>
            <p className="text-xs text-slate-500">Pending khata balances grouped by village (₹)</p>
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
            <h2 className="font-semibold text-slate-900">Equipment Utilization &amp; Profitability</h2>
            <p className="text-xs text-slate-500">Completed jobs, billable hours, revenue and fuel expenses per machine</p>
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
                <th className="px-4 py-3 text-right">Engine Hrs</th>
                <th className="px-4 py-3 text-right">Jobs Done</th>
                <th className="px-4 py-3 text-right">Billable Hrs</th>
                <th className="px-4 py-3 text-right">Revenue</th>
                <th className="px-6 py-3 text-right">Fuel Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.equipment_utilization.map((eq) => (
                <tr key={eq.id} className="hover:bg-emerald-50/30">
                  <td className="px-6 py-3 font-medium text-slate-900">{eq.name}</td>
                  <td className="px-4 py-3 text-slate-600">{labelize(eq.category)}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={eq.status} />
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-slate-700">{Number(eq.engine_hours).toFixed(1)}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-slate-700">{eq.jobs_completed}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-slate-700">{Number(eq.hours_worked).toFixed(1)}</td>
                  <td className="px-4 py-3 text-right tabular-nums font-medium text-emerald-700">
                    {formatINR(eq.revenue_paise, true)}
                  </td>
                  <td className="px-6 py-3 text-right tabular-nums text-amber-700">
                    {formatINR(eq.fuel_cost_paise, true)}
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
