'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, ClipboardCheck, FileText, Loader2, PlayCircle } from 'lucide-react';
import { apiRequest, ApiError } from '@/lib/api';
import { formatDateTime, formatINR } from '@/lib/format';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import type { Booking, Job } from '@/types';
import {
  PageHeader,
  Card,
  Modal,
  StatusBadge,
  LoadingState,
  ErrorState,
  EmptyState,
  InputField,
  inputCls,
  btnPrimary,
  btnSecondary,
} from '@/components/ui';

export default function JobsPage() {
  const { isManager, isOffice } = useAuth();
  const toast = useToast();
  const [ongoing, setOngoing] = useState<Booking[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Complete job modal
  const [completeTarget, setCompleteTarget] = useState<Booking | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    start_meter: '',
    end_meter: '',
    area_acres: '',
    downtime_hours: '0',
    farmer_confirmed: true,
    notes: '',
  });

  // Edit/verify unbilled job
  const [editTarget, setEditTarget] = useState<Job | null>(null);
  const [editForm, setEditForm] = useState({
    farmer_confirmed: false,
    area_acres: '',
    downtime_hours: '0',
    notes: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [activeBookings, completedJobs] = await Promise.all([
        apiRequest<Booking[]>('/api/bookings?status=in_progress'),
        apiRequest<Job[]>('/api/jobs'),
      ]);
      setOngoing(activeBookings);
      setJobs(completedJobs);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load jobs');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openComplete = (bk: Booking) => {
    setCompleteTarget(bk);
    setForm({
      start_meter: '',
      end_meter: '',
      area_acres: bk.field_area_acres ? String(Number(bk.field_area_acres)) : '',
      downtime_hours: '0',
      farmer_confirmed: false,
      notes: '',
    });
  };

  const onComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completeTarget) return;
    const sm = Number(form.start_meter);
    const em = Number(form.end_meter);
    const dt = Number(form.downtime_hours || 0);
    if (em < sm) {
      toast.error('End meter must be greater than or equal to start meter');
      return;
    }
    if (dt > em - sm) {
      toast.error('Downtime cannot exceed total meter difference');
      return;
    }
    setSaving(true);
    try {
      await apiRequest(`/api/jobs/${completeTarget.id}/complete`, {
        method: 'POST',
        body: {
          start_meter: sm,
          end_meter: em,
          area_acres: form.area_acres ? Number(form.area_acres) : undefined,
          downtime_hours: dt,
          farmer_confirmed: form.farmer_confirmed,
          notes: form.notes.trim() || null,
        },
      });
      toast.success('Job completed and equipment meter updated!');
      setCompleteTarget(null);
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to complete job');
    } finally {
      setSaving(false);
    }
  };

  const onUpdateJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setSaving(true);
    try {
      await apiRequest(`/api/jobs/${editTarget.id}`, {
        method: 'PATCH',
        body: {
          farmer_confirmed: editForm.farmer_confirmed,
          area_acres: editForm.area_acres ? Number(editForm.area_acres) : null,
          downtime_hours: Number(editForm.downtime_hours || 0),
          notes: editForm.notes.trim() || null,
        },
      });
      toast.success('Job record updated');
      setEditTarget(null);
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to update job');
    } finally {
      setSaving(false);
    }
  };

  const previewBillableHours = Math.max(
    0,
    Number(form.end_meter || 0) - Number(form.start_meter || 0) - Number(form.downtime_hours || 0)
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Jobs & Field Verification"
        subtitle="Capture start/end meter readings, acreage, downtime and farmer confirmation for accurate billing"
      />

      {loading ? (
        <LoadingState label="Loading jobs..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <>
          {/* Ongoing jobs */}
          <Card className="p-5">
            <div className="flex items-center gap-2 mb-4">
              <PlayCircle className="w-5 h-5 text-sky-600" />
              <h2 className="font-semibold text-slate-900">Ongoing Field Jobs ({ongoing.length})</h2>
            </div>
            {ongoing.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">No bookings currently in progress.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {ongoing.map((bk) => (
                  <div key={bk.id} className="rounded-xl border border-sky-200 bg-sky-50/40 p-4 flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-slate-900">
                            Booking #{bk.id} · {bk.equipment_name}
                          </p>
                          <p className="text-xs text-slate-600 mt-0.5">
                            {bk.farmer_name} ({bk.farmer_village}) · Operator: {bk.operator_name || 'Unassigned'}
                          </p>
                        </div>
                        <StatusBadge status="in_progress" />
                      </div>
                      <p className="text-xs text-slate-500 mt-2">
                        Rate locked: <span className="font-semibold text-slate-800">{formatINR(bk.agreed_rate_paise, true)}/{bk.agreed_billing_unit}</span>
                      </p>
                    </div>
                    <button type="button" onClick={() => openComplete(bk)} className={`${btnPrimary} w-full sm:w-auto self-start text-xs`}>
                      <ClipboardCheck className="w-4 h-4" />
                      Complete Job &amp; Record Meter
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Completed jobs */}
          <Card className="overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100">
              <h2 className="font-semibold text-slate-900">Completed Jobs ({jobs.length})</h2>
              <p className="text-xs text-slate-500">Farmer confirmation is required before an invoice can be issued</p>
            </div>
            {jobs.length === 0 ? (
              <EmptyState title="No completed jobs yet" description="Complete an in-progress booking to generate verified work records." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50/80 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                      <th className="px-5 py-3">Job / Booking</th>
                      <th className="px-4 py-3">Farmer &amp; Machine</th>
                      <th className="px-4 py-3 text-right">Meter (Start→End)</th>
                      <th className="px-4 py-3 text-right">Downtime</th>
                      <th className="px-4 py-3 text-right">Billable Qty</th>
                      <th className="px-4 py-3">Verification</th>
                      <th className="px-5 py-3 text-right">Invoice</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {jobs.map((j) => (
                      <tr key={j.id} className="hover:bg-emerald-50/30">
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <p className="font-semibold text-slate-900">Job #{j.id}</p>
                          <p className="text-xs text-slate-500">Bk #{j.booking_id} · {formatDateTime(j.completed_at)}</p>
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-medium text-slate-900">{j.farmer_name}</p>
                          <p className="text-xs text-slate-500">{j.equipment_name}</p>
                        </td>
                        <td className="px-4 py-3.5 text-right tabular-nums text-xs text-slate-700">
                          {Number(j.start_meter).toFixed(1)} → {Number(j.end_meter).toFixed(1)}
                        </td>
                        <td className="px-4 py-3.5 text-right tabular-nums text-xs text-slate-600">
                          {Number(j.downtime_hours).toFixed(2)} hr
                        </td>
                        <td className="px-4 py-3.5 text-right tabular-nums text-xs font-semibold text-emerald-800">
                          {j.agreed_billing_unit === 'acre'
                            ? j.area_acres
                              ? `${Number(j.area_acres).toFixed(2)} acres`
                              : 'Missing area'
                            : j.agreed_billing_unit === 'hour'
                            ? `${Number(j.billable_hours ?? 0).toFixed(2)} hrs`
                            : 'Day-based'}
                        </td>
                        <td className="px-4 py-3.5">
                          {j.farmer_confirmed ? (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Confirmed
                            </span>
                          ) : (
                            <StatusBadge status="warning" label="Pending Confirm" />
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          {j.invoice_id ? (
                            <Link
                              href="/invoices"
                              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              Inv #{j.invoice_id} ({formatINR(j.invoice_total_paise, true)})
                            </Link>
                          ) : (
                            <div className="inline-flex items-center gap-2">
                              {isManager && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditTarget(j);
                                    setEditForm({
                                      farmer_confirmed: j.farmer_confirmed,
                                      area_acres: j.area_acres ? String(Number(j.area_acres)) : '',
                                      downtime_hours: String(Number(j.downtime_hours)),
                                      notes: j.notes || '',
                                    });
                                  }}
                                  className={`${btnSecondary} py-1 px-2.5 text-xs`}
                                >
                                  Verify / Edit
                                </button>
                              )}
                              {isOffice && j.farmer_confirmed && (
                                <Link href="/invoices" className={`${btnPrimary} py-1 px-2.5 text-xs`}>
                                  Bill
                                </Link>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}

      {/* Complete Job Modal */}
      <Modal
        open={Boolean(completeTarget)}
        onClose={() => setCompleteTarget(null)}
        title={`Complete Job — Booking #${completeTarget?.id}`}
        subtitle={completeTarget ? `${completeTarget.equipment_name} · ${completeTarget.farmer_name}` : undefined}
      >
        <form onSubmit={onComplete} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <InputField label="Start Meter (hrs)" required>
              <input
                required
                type="number"
                step="0.01"
                min="0"
                value={form.start_meter}
                onChange={(e) => setForm({ ...form, start_meter: e.target.value })}
                className={inputCls}
                placeholder="100.0"
              />
            </InputField>
            <InputField label="End Meter (hrs)" required>
              <input
                required
                type="number"
                step="0.01"
                min="0"
                value={form.end_meter}
                onChange={(e) => setForm({ ...form, end_meter: e.target.value })}
                className={inputCls}
                placeholder="105.5"
              />
            </InputField>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <InputField label={`Area Covered (Acres)${completeTarget?.agreed_billing_unit === 'acre' ? ' *' : ''}`}>
              <input
                required={completeTarget?.agreed_billing_unit === 'acre'}
                type="number"
                step="0.001"
                min="0"
                value={form.area_acres}
                onChange={(e) => setForm({ ...form, area_acres: e.target.value })}
                className={inputCls}
                placeholder="8.5"
              />
            </InputField>
            <InputField label="Downtime (hrs)">
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.downtime_hours}
                onChange={(e) => setForm({ ...form, downtime_hours: e.target.value })}
                className={inputCls}
              />
            </InputField>
          </div>

          {completeTarget?.agreed_billing_unit === 'hour' && form.start_meter && form.end_meter && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-900">
              Calculated billable hours: <strong>{previewBillableHours.toFixed(2)} hrs</strong>
              {completeTarget.agreed_rate_paise && (
                <span> · Est. total: <strong>{formatINR(Math.round(Number(completeTarget.agreed_rate_paise) * previewBillableHours))}</strong></span>
              )}
            </div>
          )}

          <label className="flex items-center gap-2 text-sm text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={form.farmer_confirmed}
              onChange={(e) => setForm({ ...form, farmer_confirmed: e.target.checked })}
              className="rounded border-slate-300 text-emerald-700"
            />
            Farmer confirmed completed work and readings
          </label>
          <InputField label="Completion Notes">
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className={inputCls}
              placeholder="Field condition, crop notes..."
            />
          </InputField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCompleteTarget(null)} className={btnSecondary}>
              Cancel
            </button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Submit Completed Job
            </button>
          </div>
        </form>
      </Modal>

      {/* Verify/Edit Unbilled Job Modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={`Verify Job #${editTarget?.id}`}
        subtitle="Only unbilled jobs can be verified or adjusted"
      >
        <form onSubmit={onUpdateJob} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <InputField label="Area Covered (Acres)">
              <input
                type="number"
                step="0.001"
                min="0"
                value={editForm.area_acres}
                onChange={(e) => setEditForm({ ...editForm, area_acres: e.target.value })}
                className={inputCls}
              />
            </InputField>
            <InputField label="Downtime (hrs)">
              <input
                type="number"
                step="0.01"
                min="0"
                value={editForm.downtime_hours}
                onChange={(e) => setEditForm({ ...editForm, downtime_hours: e.target.value })}
                className={inputCls}
              />
            </InputField>
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={editForm.farmer_confirmed}
              onChange={(e) => setEditForm({ ...editForm, farmer_confirmed: e.target.checked })}
              className="rounded border-slate-300 text-emerald-700"
            />
            Farmer confirmed work completion
          </label>
          <InputField label="Notes">
            <textarea
              rows={2}
              value={editForm.notes}
              onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
              className={inputCls}
            />
          </InputField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditTarget(null)} className={btnSecondary}>
              Cancel
            </button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Verification
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
