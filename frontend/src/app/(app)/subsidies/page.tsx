'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Hourglass, Landmark, Loader2, Pencil, Plus } from 'lucide-react';
import { apiRequest, ApiError } from '@/lib/api';
import { formatDate, formatINR, labelize, paiseToRupees, toLocalDateTimeInput } from '@/lib/format';
import { useToast } from '@/context/ToastContext';
import type { Equipment, SubsidyClaim } from '@/types';
import {
  PageHeader,
  Card,
  StatCard,
  StatusBadge,
  Modal,
  LoadingState,
  ErrorState,
  EmptyState,
  InputField,
  inputCls,
  btnPrimary,
  btnSecondary,
} from '@/components/ui';

// "Partially received" and "received" are set from the amount received
const STATUSES = ['draft', 'applied', 'under_verification', 'approved', 'rejected'];
const STATUS_TONES: Record<string, string> = {
  applied: 'in_progress',
  under_verification: 'in_progress',
  approved: 'warning',
  partially_received: 'partial',
  received: 'paid',
  rejected: 'overdue',
};

const EMPTY_FORM = {
  equipment_id: '',
  scheme_name: '',
  eligibility_basis: '',
  purchase_rupees: '',
  percent: '40',
  application_ref: '',
  application_date: '',
  remarks: '',
};

const toDateInput = (iso: string | null) => (iso ? toLocalDateTimeInput(iso).slice(0, 10) : '');

export default function SubsidiesPage() {
  const toast = useToast();
  const [claims, setClaims] = useState<SubsidyClaim[]>([]);
  const [machines, setMachines] = useState<Equipment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editing, setEditing] = useState<SubsidyClaim | null>(null);
  const [update, setUpdate] = useState({
    status: '',
    received_rupees: '',
    application_ref: '',
    application_date: '',
    approval_date: '',
    remarks: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [claimRows, equipment] = await Promise.all([
        apiRequest<SubsidyClaim[]>('/api/subsidies'),
        apiRequest<Equipment[]>('/api/equipment'),
      ]);
      setClaims(claimRows);
      setMachines(equipment.filter((e) => !e.is_small_tool));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load subsidy claims');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openEdit = (claim: SubsidyClaim) => {
    setUpdate({
      status: STATUSES.includes(claim.status) ? claim.status : 'approved',
      received_rupees: paiseToRupees(claim.received_paise),
      application_ref: claim.application_ref ?? '',
      application_date: toDateInput(claim.application_date),
      approval_date: toDateInput(claim.approval_date),
      remarks: claim.remarks ?? '',
    });
    setEditing(claim);
  };

  const save = async (request: () => Promise<unknown>, done: string, close: () => void) => {
    setSaving(true);
    try {
      await request();
      toast.success(done);
      close();
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to save the claim');
    } finally {
      setSaving(false);
    }
  };

  const onCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const body = {
      equipmentId: form.equipment_id,
      schemeName: form.scheme_name.trim(),
      eligibilityBasis: form.eligibility_basis.trim(),
      purchaseCost: Number(form.purchase_rupees),
      subsidyPercent: Number(form.percent),
      applicationRef: form.application_ref.trim() || null,
      applicationDate: form.application_date || null,
      remarks: form.remarks.trim() || null,
    };
    save(() => apiRequest('/api/subsidies', { method: 'POST', body }), 'Subsidy claim added', () => setCreateOpen(false));
  };

  const onUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const body = {
      status: update.status.toUpperCase(),
      amountReceived: Number(update.received_rupees),
      applicationRef: update.application_ref.trim() || null,
      applicationDate: update.application_date || null,
      approvalDate: update.approval_date || null,
      remarks: update.remarks.trim() || null,
    };
    save(
      () => apiRequest(`/api/subsidies/${editing.id}`, { method: 'PATCH', body }),
      'Subsidy claim updated',
      () => setEditing(null),
    );
  };

  if (loading) return <LoadingState label="Loading subsidy claims..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const total = (key: 'claim_paise' | 'received_paise' | 'pending_paise') =>
    formatINR(claims.filter((c) => c.status !== 'rejected').reduce((sum, c) => sum + Number(c[key]), 0), true);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Subsidy Claims"
        subtitle="Track government subsidy on machines, such as the 40% claim for the new harvester"
        actions={
          <button
            type="button"
            onClick={() => {
              setForm(EMPTY_FORM);
              setCreateOpen(true);
            }}
            className={btnPrimary}
          >
            <Plus className="w-4 h-4" />
            New Claim
          </button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Claimed" value={total('claim_paise')} icon={Landmark} tone="blue" hint="Not counting rejected claims" />
        <StatCard label="Received" value={total('received_paise')} icon={CheckCircle2} tone="green" />
        <StatCard label="Still to Come" value={total('pending_paise')} icon={Hourglass} tone="amber" />
      </div>

      <Card className="overflow-hidden">
        {claims.length === 0 ? (
          <EmptyState title="No subsidy claims" description="Add a claim when you buy a machine that qualifies for a subsidy." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50/80 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="px-6 py-3">Machine</th>
                  <th className="px-4 py-3">Scheme</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Claim</th>
                  <th className="px-4 py-3 text-right">Received</th>
                  <th className="px-4 py-3 text-right">Pending</th>
                  <th className="px-6 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {claims.map((c) => (
                  <tr key={c.id} className="hover:bg-emerald-50/30 align-top">
                    <td className="px-6 py-3.5">
                      <p className="font-medium text-slate-900">{c.equipment_name}</p>
                      <p className="text-xs text-slate-500">{c.code}</p>
                    </td>
                    <td className="px-4 py-3.5 max-w-xs">
                      <p className="text-slate-800">{c.scheme_name}</p>
                      <p className="text-xs text-slate-500">
                        {c.application_date ? `Applied ${formatDate(c.application_date)}` : 'Not applied yet'}
                        {c.application_ref && ` · ${c.application_ref}`}
                      </p>
                      {c.approval_date && <p className="text-xs text-slate-500">Approved {formatDate(c.approval_date)}</p>}
                      {c.remarks && <p className="text-xs text-slate-500 mt-1">{c.remarks}</p>}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={STATUS_TONES[c.status] ?? c.status} label={labelize(c.status)} />
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-slate-900">
                      {formatINR(c.claim_paise, true)}
                      <p className="text-xs text-slate-500">
                        {c.subsidy_percent}% of {formatINR(c.purchase_cost_paise, true)}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-emerald-700">{formatINR(c.received_paise, true)}</td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-amber-700">{formatINR(c.pending_paise, true)}</td>
                    <td className="px-6 py-3.5 text-right">
                      <button type="button" onClick={() => openEdit(c)} className={`${btnSecondary} py-1.5 px-3 text-xs`}>
                        <Pencil className="w-3.5 h-3.5" />
                        Update
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="New Subsidy Claim" size="lg">
        <form onSubmit={onCreate} className="space-y-4">
          <InputField label="Machine" required>
            <select
              required
              value={form.equipment_id}
              onChange={(e) => {
                const machine = machines.find((m) => m.id === e.target.value);
                setForm({
                  ...form,
                  equipment_id: e.target.value,
                  purchase_rupees: machine?.purchase_cost_paise ? paiseToRupees(machine.purchase_cost_paise) : '',
                });
              }}
              className={inputCls}
            >
              <option value="">Choose a machine</option>
              {machines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </InputField>
          <InputField label="Scheme Name" required>
            <input
              required
              minLength={3}
              maxLength={200}
              value={form.scheme_name}
              onChange={(e) => setForm({ ...form, scheme_name: e.target.value })}
              className={inputCls}
              placeholder="SMAM Custom Hiring Centre Subsidy"
            />
          </InputField>
          <InputField label="Why the Machine Qualifies" required>
            <input
              required
              minLength={5}
              value={form.eligibility_basis}
              onChange={(e) => setForm({ ...form, eligibility_basis: e.target.value })}
              className={inputCls}
              placeholder="Registered custom hiring centre, new harvester"
            />
          </InputField>
          <div className="grid grid-cols-2 gap-3">
            <InputField label="Purchase Cost (₹)" required>
              <input
                required
                type="number"
                min="1"
                step="0.01"
                value={form.purchase_rupees}
                onChange={(e) => setForm({ ...form, purchase_rupees: e.target.value })}
                className={inputCls}
              />
            </InputField>
            <InputField label="Subsidy (%)" required>
              <input
                required
                type="number"
                min="0.01"
                max="100"
                step="0.01"
                value={form.percent}
                onChange={(e) => setForm({ ...form, percent: e.target.value })}
                className={inputCls}
              />
            </InputField>
            <InputField label="Application Number">
              <input
                maxLength={120}
                value={form.application_ref}
                onChange={(e) => setForm({ ...form, application_ref: e.target.value })}
                className={inputCls}
              />
            </InputField>
            <InputField label="Applied On">
              <input
                type="date"
                value={form.application_date}
                onChange={(e) => setForm({ ...form, application_date: e.target.value })}
                className={inputCls}
              />
            </InputField>
          </div>
          <InputField label="Remarks">
            <input value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} className={inputCls} />
          </InputField>
          <p className="rounded-xl bg-slate-50 p-4 text-sm font-semibold text-slate-900">
            Claim amount: {formatINR(Number(form.purchase_rupees) * Number(form.percent), true)}
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className={btnSecondary}>
              Cancel
            </button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Add Claim
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={`Update ${editing?.code ?? ''}`}
        subtitle={`${editing?.equipment_name ?? ''} · claim of ${formatINR(editing?.claim_paise, true)}`}
      >
        <form onSubmit={onUpdate} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <InputField label="Status" required>
              <select value={update.status} onChange={(e) => setUpdate({ ...update, status: e.target.value })} className={inputCls}>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {labelize(s)}
                  </option>
                ))}
              </select>
            </InputField>
            <InputField label="Total Received So Far (₹)" required>
              <input
                required
                type="number"
                min="0"
                max={paiseToRupees(editing?.claim_paise)}
                step="0.01"
                value={update.received_rupees}
                onChange={(e) => setUpdate({ ...update, received_rupees: e.target.value })}
                className={inputCls}
              />
            </InputField>
            <InputField label="Application Number">
              <input
                maxLength={120}
                value={update.application_ref}
                onChange={(e) => setUpdate({ ...update, application_ref: e.target.value })}
                className={inputCls}
              />
            </InputField>
            <InputField label="Applied On">
              <input
                type="date"
                value={update.application_date}
                onChange={(e) => setUpdate({ ...update, application_date: e.target.value })}
                className={inputCls}
              />
            </InputField>
            <InputField label="Approved On">
              <input
                type="date"
                value={update.approval_date}
                onChange={(e) => setUpdate({ ...update, approval_date: e.target.value })}
                className={inputCls}
              />
            </InputField>
            <InputField label="Remarks">
              <input
                value={update.remarks}
                onChange={(e) => setUpdate({ ...update, remarks: e.target.value })}
                className={inputCls}
              />
            </InputField>
          </div>
          <p className="text-xs text-slate-500">Once money arrives, the status changes to partially received or received by itself.</p>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditing(null)} className={btnSecondary}>
              Cancel
            </button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Save
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
