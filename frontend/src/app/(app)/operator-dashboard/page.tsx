'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ClipboardCheck,
  PlayCircle,
  CheckCircle2,
  Tractor,
  Fuel,
  CalendarRange,
  Phone,
  RefreshCw,
  ArrowRight,
  Radio,
} from 'lucide-react';
import { apiRequest, ApiError } from '@/lib/api';
import { useLiveRefresh } from '@/lib/useLiveRefresh';
import { formatDateTime } from '@/lib/format';
import { useAuth } from '@/context/AuthContext';
import type { Equipment, Job } from '@/types';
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

export default function OperatorDashboardPage() {
  const { user } = useAuth();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const [jb, eq] = await Promise.all([
        apiRequest<Job[]>('/api/jobs'),
        apiRequest<Equipment[]>('/api/equipment'),
      ]);
      setJobs(Array.isArray(jb) ? jb : []);
      setEquipment(Array.isArray(eq) ? eq : []);
    } catch (err) {
      if (!silent) setError(err instanceof ApiError ? err.message : 'Failed to load operator dashboard');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  const { lastUpdated } = useLiveRefresh(() => load(true), { intervalMs: 15000 });

  if (loading) return <LoadingState label="Loading your field dashboard..." />;
  if (error) return <ErrorState message={error} onRetry={() => load(false)} />;

  const assigned = jobs.filter((j) => j.status === 'assigned');
  const inProgress = jobs.filter((j) => j.status === 'in_progress');
  const completed = jobs.filter((j) => ['submitted', 'confirmed', 'completed'].includes(j.status));
  const availableMachines = equipment.filter((e) => e.status === 'available').length;
  const activeQueue = [...inProgress, ...assigned];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Operator Field Hub${user?.name ? ` — ${user.name}` : ''}`}
        subtitle="Your live assigned jobs, start/end meter workflow, field photos and diesel log shortcuts"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-medium text-emerald-800">
              <Radio className="w-3.5 h-3.5 animate-pulse text-emerald-600" />
              Live {lastUpdated ? `· ${lastUpdated.toLocaleTimeString()}` : ''}
            </span>
            <button type="button" onClick={() => load(false)} className={btnSecondary}>
              <RefreshCw className="w-4 h-4" /> Refresh
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Assigned Jobs" value={assigned.length} icon={ClipboardCheck} tone="amber" hint="Ready to start" />
        <StatCard label="In Progress" value={inProgress.length} icon={PlayCircle} tone="blue" hint="Currently in field" />
        <StatCard label="Completed Jobs" value={completed.length} icon={CheckCircle2} tone="green" hint="Submitted / confirmed" />
        <StatCard label="Machines Ready" value={availableMachines} icon={Tractor} tone="green" hint={`${equipment.length} total fleet`} />
      </div>

      {/* Live Job List */}
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100">
          <h2 className="text-sm font-semibold text-slate-900">Active & Upcoming Field Jobs ({activeQueue.length})</h2>
          <Link href="/jobs" className="text-xs font-medium text-emerald-700 hover:underline inline-flex items-center gap-1">
            Open Full Jobs Board <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
        {activeQueue.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-500">
            No active jobs right now. Check the bookings schedule or log diesel refills.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {activeQueue.map((j) => (
              <div key={j.id} className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-semibold text-slate-900 text-sm">{j.farmer_name} — {j.equipment_name}</p>
                    <StatusBadge status={j.status === 'in_progress' ? 'in_progress' : 'confirmed'} />
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {j.farmer_village} · Booking: {j.booking_code}
                    {j.field_area_acres ? ` · ${j.field_area_acres} ac` : ''}
                    {` · Start meter: ${j.start_meter ?? j.equipment_meter ?? '—'}`}
                    {j.start_at && ` · ${formatDateTime(j.start_at)}`}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Link href="/jobs" className={`${btnPrimary} text-xs py-1.5`}>
                    {j.status === 'in_progress' ? 'Complete & Photo' : 'Start Job'}
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Field Shortcuts */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Link href="/jobs" className="rounded-xl border border-slate-200 bg-white hover:bg-emerald-50 hover:border-emerald-200 p-4 flex items-center gap-3 text-sm font-medium text-slate-800">
          <ClipboardCheck className="w-5 h-5 text-emerald-700" /> Record Readings & Photos
        </Link>
        <Link href="/fuel" className="rounded-xl border border-slate-200 bg-white hover:bg-emerald-50 hover:border-emerald-200 p-4 flex items-center gap-3 text-sm font-medium text-slate-800">
          <Fuel className="w-5 h-5 text-amber-600" /> Log Diesel Fill
        </Link>
        <Link href="/bookings" className="rounded-xl border border-slate-200 bg-white hover:bg-emerald-50 hover:border-emerald-200 p-4 flex items-center gap-3 text-sm font-medium text-slate-800">
          <CalendarRange className="w-5 h-5 text-sky-600" /> View Schedule
        </Link>
        <Link href="/equipment" className="rounded-xl border border-slate-200 bg-white hover:bg-emerald-50 hover:border-emerald-200 p-4 flex items-center gap-3 text-sm font-medium text-slate-800">
          <Tractor className="w-5 h-5 text-emerald-700" /> Machine Status
        </Link>
      </div>
    </div>
  );
}
