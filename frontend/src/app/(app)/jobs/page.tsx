'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, ClipboardCheck, FileText, Loader2, PlayCircle, Camera, Sprout } from 'lucide-react';
import { API_BASE_URL, apiRequest, ApiError, getToken } from '@/lib/api';
import { formatDateTime, formatINR } from '@/lib/format';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import type { Job } from '@/types';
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
  const { isManager, isOffice, isOperator } = useAuth();
  const canWork = isManager || isOperator;
  const toast = useToast();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Start job modal
  const [startTarget, setStartTarget] = useState<Job | null>(null);
  const [startMeter, setStartMeter] = useState('');

  // Complete job modal
  const [completeTarget, setCompleteTarget] = useState<Job | null>(null);
  const [saving, setSaving] = useState(false);
  const [photoFiles, setPhotoFiles] = useState<File[]>([]);
  const [strawPromptJob, setStrawPromptJob] = useState<Job | null>(null);
  const [form, setForm] = useState({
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
      setJobs(await apiRequest<Job[]>('/api/jobs'));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load jobs');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openStart = (job: Job) => {
    setStartTarget(job);
    setStartMeter(String(Number(job.equipment_meter)));
  };

  // The Start button on the Bookings page links here as /jobs?start=<job id>
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('start');
    const job = jobs.find((j) => j.id === id && j.status === 'assigned');
    if (!job) return;
    openStart(job);
    window.history.replaceState(null, '', '/jobs');
  }, [jobs]);

  const onStart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!startTarget) return;
    setSaving(true);
    try {
      await apiRequest(`/api/jobs/${startTarget.id}/start`, {
        method: 'POST',
        body: { startHourMeter: Number(startMeter) },
      });
      toast.success('Job started');
      setStartTarget(null);
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to start job');
    } finally {
      setSaving(false);
    }
  };

  const openComplete = (job: Job) => {
    setCompleteTarget(job);
    setForm({
      end_meter: '',
      area_acres: job.field_area_acres ? String(Number(job.field_area_acres)) : '',
      downtime_hours: '0',
      farmer_confirmed: false,
      notes: '',
    });
  };

  // Invoices are issued from the Invoices page, where a discount can be added
  const confirmByFarmer = (jobId: string) =>
    apiRequest(`/api/jobs/${jobId}/confirm`, {
      method: 'POST',
      body: { status: 'APPROVED', autoGenerateInvoice: false },
    });

  const onComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completeTarget) return;
    const worked = Number(form.end_meter) - Number(completeTarget.start_meter);
    const downtime = Number(form.downtime_hours || 0);
    if (worked < 0) {
      toast.error('End meter must be greater than or equal to start meter');
      return;
    }
    if (downtime > worked) {
      toast.error('Downtime cannot exceed total meter difference');
      return;
    }
    setSaving(true);
    try {
      await apiRequest(`/api/jobs/${completeTarget.id}/submit`, {
        method: 'POST',
        body: {
          endHourMeter: Number(form.end_meter),
          completedAreaValue: Number(form.area_acres || 0),
          completedAreaUnit: 'ACRE',
          downtimeMinutes: Math.round(downtime * 60),
          operatorRemarks: form.notes.trim() || null,
        },
      });
      if (photoFiles.length > 0) {
        const fd = new FormData();
        photoFiles.forEach((f) => fd.append('photos', f));
        fd.append('caption', `Completed field photo — ${completeTarget.farmer_name || ''}`);
        const token = getToken();
        const upRes = await fetch(`${API_BASE_URL}/api/jobs/${completeTarget.id}/photos`, {
          method: 'POST',
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          body: fd,
        });
        if (!upRes.ok) {
          toast.error('Job submitted, but field photo upload failed');
        }
      }
      const completedSnapshot = completeTarget;
      setCompleteTarget(null);
      setPhotoFiles([]);
      if (form.farmer_confirmed) await confirmByFarmer(completedSnapshot.id);
      toast.success('Job completed and equipment meter updated!');
      if (/harvest|combine/i.test(String(completedSnapshot.equipment_name || ''))) {
        setStrawPromptJob(completedSnapshot);
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to complete job');
    } finally {
      setSaving(false);
      load();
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
          completedAreaAcres: editForm.area_acres ? Number(editForm.area_acres) : undefined,
          downtimeMinutes: Math.round(Number(editForm.downtime_hours || 0) * 60),
          operatorRemarks: editForm.notes.trim() || null,
        },
      });
      if (editForm.farmer_confirmed && !editTarget.farmer_confirmed) await confirmByFarmer(editTarget.id);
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
    Number(form.end_meter || 0) - Number(completeTarget?.start_meter || 0) - Number(form.downtime_hours || 0)
  );

  const assigned = jobs.filter((j) => j.status === 'assigned');
  const ongoing = jobs.filter((j) => j.status === 'in_progress');
  const completed = jobs.filter((j) => ['submitted', 'confirmed', 'disputed', 'completed'].includes(j.status));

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
          {/* Jobs waiting to start, and jobs being worked on */}
          {[
            { title: 'Ongoing Field Jobs', rows: ongoing, empty: 'No jobs currently in progress.' },
            { title: 'Scheduled Jobs', rows: assigned, empty: 'No confirmed bookings waiting to start.' },
          ].map((section) => (
            <Card key={section.title} className="p-5">
              <div className="flex items-center gap-2 mb-4">
                <PlayCircle className="w-5 h-5 text-sky-600" />
                <h2 className="font-semibold text-slate-900">
                  {section.title} ({section.rows.length})
                </h2>
              </div>
              {section.rows.length === 0 ? (
                <p className="text-sm text-slate-500 py-4">{section.empty}</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {section.rows.map((j) => (
                    <div key={j.id} className="rounded-xl border border-sky-200 bg-sky-50/40 p-4 flex flex-col justify-between gap-3">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-semibold text-slate-900">
                              {j.code} · {j.equipment_name}
                            </p>
                            <p className="text-xs text-slate-600 mt-0.5">
                              {j.farmer_name} ({j.farmer_village}) · Operator: {j.operator_name}
                            </p>
                          </div>
                          <StatusBadge status={j.status === 'assigned' ? 'confirmed' : 'in_progress'} />
                        </div>
                        <p className="text-xs text-slate-500 mt-2">
                          {formatDateTime(j.start_at)} · Rate:{' '}
                          <span className="font-semibold text-slate-800">
                            {formatINR(j.agreed_rate_paise, true)}/{j.agreed_billing_unit}
                          </span>
                        </p>
                      </div>
                      {j.status === 'assigned' && j.equipment_status !== 'available' ? (
                        <p className="text-xs font-medium text-rose-700">
                          This machine is out of service. Reschedule the booking first.
                        </p>
                      ) : (
                        canWork && (
                          <button
                            type="button"
                            onClick={() => (j.status === 'assigned' ? openStart(j) : openComplete(j))}
                            className={`${btnPrimary} w-full sm:w-auto self-start text-xs`}
                          >
                            <ClipboardCheck className="w-4 h-4" />
                            {j.status === 'assigned' ? 'Start Job' : 'Complete Job & Record Meter'}
                          </button>
                        )
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Card>
          ))}

          {/* Completed jobs */}
          <Card className="overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100">
              <h2 className="font-semibold text-slate-900">Completed Jobs ({completed.length})</h2>
              <p className="text-xs text-slate-500">Farmer confirmation is required before an invoice can be issued</p>
            </div>
            {completed.length === 0 ? (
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
                    {completed.map((j) => (
                      <tr key={j.id} className="hover:bg-emerald-50/30">
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <p className="font-semibold text-slate-900">{j.code}</p>
                          <p className="text-xs text-slate-500">{j.booking_code} · {formatDateTime(j.completed_at)}</p>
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
                            ? `${Number(j.billable_hours).toFixed(2)} hrs`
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
                              {j.invoice_code} ({formatINR(j.invoice_total_paise, true)})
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

      {/* Start Job Modal */}
      <Modal
        open={Boolean(startTarget)}
        onClose={() => setStartTarget(null)}
        title={`Start Job ${startTarget?.code}`}
        subtitle={startTarget ? `${startTarget.equipment_name} · ${startTarget.farmer_name}` : undefined}
      >
        <form onSubmit={onStart} className="space-y-4">
          <InputField label="Start Meter (hrs)" required>
            <input
              required
              type="number"
              step="0.01"
              min="0"
              value={startMeter}
              onChange={(e) => setStartMeter(e.target.value)}
              className={inputCls}
            />
          </InputField>
          <p className="text-xs text-slate-500">Check this against the machine. Billing starts from this reading.</p>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setStartTarget(null)} className={btnSecondary}>
              Cancel
            </button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Start Job
            </button>
          </div>
        </form>
      </Modal>

      {/* Complete Job Modal */}
      <Modal
        open={Boolean(completeTarget)}
        onClose={() => setCompleteTarget(null)}
        title={`Complete Job ${completeTarget?.code}`}
        subtitle={completeTarget ? `${completeTarget.equipment_name} · ${completeTarget.farmer_name}` : undefined}
      >
        <form onSubmit={onComplete} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <InputField label="Start Meter (hrs)">
              <input disabled value={Number(completeTarget?.start_meter ?? 0)} className={inputCls} />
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

          {completeTarget?.agreed_billing_unit === 'hour' && form.end_meter && (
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
          <InputField label="Field Completion Photos (optional)">
            <label className="flex items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-600 hover:bg-slate-100 cursor-pointer">
              <Camera className="w-4 h-4 text-emerald-700" />
              <span>
                {photoFiles.length > 0
                  ? `${photoFiles.length} photo(s) selected`
                  : 'Upload photos of finished field'}
              </span>
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => setPhotoFiles(Array.from(e.target.files || []))}
              />
            </label>
          </InputField>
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

      {/* Post-harvest Straw Reaper Prompt */}
      <Modal
        open={Boolean(strawPromptJob)}
        onClose={() => setStrawPromptJob(null)}
        title="Book a Straw Reaper?"
        subtitle="Prevent stubble burning and protect MSP / Kisan Samman Nidhi eligibility"
      >
        <div className="space-y-4">
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900 flex items-start gap-3">
            <Sprout className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Harvest completed for {strawPromptJob?.farmer_name}</p>
              <p className="text-xs mt-1 text-amber-800">
                Offer a follow-up straw reaper booking right away so crop residue is cleared without burning.
              </p>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setStrawPromptJob(null)} className={btnSecondary}>
              Not now
            </button>
            <Link
              href="/bookings"
              onClick={() => setStrawPromptJob(null)}
              className={btnPrimary}
            >
              Book Straw Reaper
            </Link>
          </div>
        </div>
      </Modal>

      {/* Verify/Edit Unbilled Job Modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={`Verify Job ${editTarget?.code}`}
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
              disabled={editTarget?.farmer_confirmed}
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
