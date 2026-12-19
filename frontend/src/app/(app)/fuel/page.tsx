'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Fuel, Droplets, IndianRupee, Loader2 } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { apiRequest, ApiError } from '@/lib/api';
import { formatDateTime, formatINR } from '@/lib/format';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import type { Equipment, FuelLog, FuelSummary, Job } from '@/types';
import {
  PageHeader,
  Card,
  StatCard,
  Modal,
  LoadingState,
  ErrorState,
  EmptyState,
  InputField,
  inputCls,
  btnPrimary,
  btnSecondary,
} from '@/components/ui';

export default function FuelPage() {
  const { isManager, isOffice, isOperator } = useAuth();
  const toast = useToast();
  const [logs, setLogs] = useState<FuelLog[]>([]);
  const [summary, setSummary] = useState<FuelSummary | null>(null);
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [filterEq, setFilterEq] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ equipment_id: '', job_id: '', litres: '', cost_rupees: '', meter: '', notes: '' });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = filterEq ? `?equipment_id=${filterEq}` : '';
      const reqs: Promise<unknown>[] = [
        apiRequest<FuelLog[]>(`/api/fuel-logs${qs}`),
        apiRequest<Equipment[]>('/api/equipment'),
        apiRequest<Job[]>('/api/jobs'),
      ];
      if (isOffice) reqs.push(apiRequest<FuelSummary>('/api/fuel-logs/summary'));
      const res = await Promise.all(reqs);
      setLogs(res[0] as FuelLog[]);
      setEquipment(res[1] as Equipment[]);
      setJobs(res[2] as Job[]);
      if (isOffice) setSummary(res[3] as FuelSummary);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load fuel logs');
    } finally {
      setLoading(false);
    }
  }, [filterEq, isOffice]);

  useEffect(() => {
    load();
  }, [load]);

  const matchingJobs = jobs.filter((j) => j.equipment_id === form.equipment_id);

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/fuel-logs', {
        method: 'POST',
        body: {
          equipmentId: form.equipment_id,
          jobId: form.job_id || null,
          quantityLiters: Number(form.litres),
          totalCost: Number(form.cost_rupees),
          meterReading: Number(form.meter),
          remarks: form.notes.trim() || null,
        },
      });
      toast.success('Fuel log recorded');
      setOpen(false);
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to record fuel log');
    } finally {
      setSaving(false);
    }
  };

  const chartData = (summary?.by_equipment || [])
    .filter((x) => Number(x.total_cost_paise) > 0)
    .map((x) => ({
      name: x.equipment_name.length > 20 ? x.equipment_name.slice(0, 18) + '…' : x.equipment_name,
      Cost: Math.round(Number(x.total_cost_paise) / 100),
      Litres: Number(x.total_litres),
    }));

  const avgRate =
    summary && Number(summary.totals.total_litres) > 0
      ? Math.round(Number(summary.totals.total_cost_paise) / Number(summary.totals.total_litres))
      : 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Fuel Logs & Diesel Costs"
        subtitle="Track diesel refills per machine and job with strict equipment-job validation"
        actions={
          (isManager || isOperator) && (
            <button
              type="button"
              onClick={() => {
                // Operators pick from the machines they have jobs on
                const first = equipment.find((eq) => isManager || jobs.some((j) => j.equipment_id === eq.id));
                setForm({
                  equipment_id: first?.id || '',
                  job_id: '',
                  litres: '',
                  cost_rupees: '',
                  meter: first?.engine_hours || '',
                  notes: '',
                });
                setOpen(true);
              }}
              className={btnPrimary}
            >
              <Plus className="w-4 h-4" />
              Record Fuel Refill
            </button>
          )
        }
      />

      {loading ? (
        <LoadingState label="Loading fuel records..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <>
          {summary && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <StatCard label="Total Diesel" value={`${Number(summary.totals.total_litres).toFixed(1)} L`} icon={Droplets} tone="blue" hint={`${summary.totals.log_count} refills`} />
              <StatCard label="Total Fuel Expense" value={formatINR(summary.totals.total_cost_paise, true)} icon={IndianRupee} tone="amber" />
              <StatCard label="Avg Rate / Litre" value={formatINR(avgRate)} icon={Fuel} tone="slate" />
            </div>
          )}

          {chartData.length > 0 && (
            <Card className="p-5">
              <h2 className="font-semibold text-slate-900 mb-3">Fuel Expense by Equipment (₹)</h2>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8e4" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 12, fill: '#64748b' }} tickFormatter={(v) => `₹${v}`} />
                    <Tooltip formatter={(val: number) => [`₹${val.toLocaleString('en-IN')}`, 'Fuel Cost']} />
                    <Bar dataKey="Cost" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}

          <Card className="p-4 flex items-center gap-3">
            <select value={filterEq} onChange={(e) => setFilterEq(e.target.value)} className={`${inputCls} sm:w-72`}>
              <option value="">All equipment</option>
              {equipment.map((eq) => (
                <option key={eq.id} value={eq.id}>
                  {eq.name}
                </option>
              ))}
            </select>
          </Card>

          <Card className="overflow-hidden">
            {logs.length === 0 ? (
              <EmptyState title="No fuel logs recorded" description="Record diesel consumption to monitor machine operating expenses." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50/80 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                      <th className="px-6 py-3">Date</th>
                      <th className="px-4 py-3">Equipment</th>
                      <th className="px-4 py-3">Linked Job</th>
                      <th className="px-4 py-3 text-right">Litres</th>
                      <th className="px-4 py-3 text-right">Rate/L</th>
                      <th className="px-4 py-3 text-right">Total Cost</th>
                      <th className="px-6 py-3">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {logs.map((fl) => (
                      <tr key={fl.id} className="hover:bg-emerald-50/30">
                        <td className="px-6 py-3.5 text-xs text-slate-600 whitespace-nowrap">{formatDateTime(fl.filled_at)}</td>
                        <td className="px-4 py-3.5 font-medium text-slate-900">{fl.equipment_name}</td>
                        <td className="px-4 py-3.5 text-xs text-slate-600">
                          {fl.job_code || 'General'}
                        </td>
                        <td className="px-4 py-3.5 text-right tabular-nums text-slate-800">{Number(fl.litres).toFixed(2)} L</td>
                        <td className="px-4 py-3.5 text-right tabular-nums text-xs text-slate-500">
                          {fl.rate_per_litre_paise ? formatINR(fl.rate_per_litre_paise) : '—'}
                        </td>
                        <td className="px-4 py-3.5 text-right tabular-nums font-semibold text-amber-700">
                          {formatINR(fl.cost_paise)}
                        </td>
                        <td className="px-6 py-3.5 text-xs text-slate-500">{fl.notes || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Record Fuel Log"
        subtitle="Only jobs belonging to the selected equipment can be linked"
      >
        <form onSubmit={onSave} className="space-y-4">
          <InputField label="Equipment" required>
            <select
              required
              value={form.equipment_id}
              onChange={(e) =>
                setForm({
                  ...form,
                  equipment_id: e.target.value,
                  job_id: '',
                  meter: equipment.find((eq) => eq.id === e.target.value)?.engine_hours || '',
                })
              }
              className={inputCls}
            >
              <option value="">Select equipment</option>
              {equipment.map((eq) => (
                <option key={eq.id} value={eq.id}>
                  {eq.name}
                </option>
              ))}
            </select>
          </InputField>
          <InputField label={`Linked Job${isOperator ? ' (required for operators)' : ' (optional)'}`} required={isOperator}>
            <select
              required={isOperator}
              value={form.job_id}
              onChange={(e) => setForm({ ...form, job_id: e.target.value })}
              className={inputCls}
            >
              <option value="">{isOperator ? 'Select your job' : 'General / Tank Refill'}</option>
              {matchingJobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.code} — {j.farmer_name} ({j.booking_code})
                </option>
              ))}
            </select>
          </InputField>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <InputField label="Litres" required>
              <input
                required
                type="number"
                step="0.01"
                min="0.01"
                value={form.litres}
                onChange={(e) => setForm({ ...form, litres: e.target.value })}
                className={inputCls}
                placeholder="35.5"
              />
            </InputField>
            <InputField label="Total Cost (₹)" required>
              <input
                required
                type="number"
                step="0.01"
                min="0"
                value={form.cost_rupees}
                onChange={(e) => setForm({ ...form, cost_rupees: e.target.value })}
                className={inputCls}
                placeholder="3372.50"
              />
            </InputField>
            <InputField label="Engine Meter (hrs)" required>
              <input
                required
                type="number"
                step="0.01"
                min="0"
                value={form.meter}
                onChange={(e) => setForm({ ...form, meter: e.target.value })}
                className={inputCls}
              />
            </InputField>
          </div>
          <InputField label="Notes / Pump Name">
            <input
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className={inputCls}
              placeholder="Indore HP Pump"
            />
          </InputField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpen(false)} className={btnSecondary}>
              Cancel
            </button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Fuel Log
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
