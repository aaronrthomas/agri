'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Landmark, Plus, Loader2, CheckCircle2, Clock } from 'lucide-react';
import { apiRequest, ApiError } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import type { Equipment } from '@/types';
import {
  PageHeader,
  Card,
  StatCard,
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

interface SubsidyClaim {
  id: string;
  claim_code?: string;
  claimCode?: string;
  equipment_id?: string;
  equipment_name?: string;
  equipmentName?: string;
  scheme_name?: string;
  schemeName?: string;
  eligibility_basis?: string;
  purchase_cost?: number | string;
  subsidy_percent?: number | string;
  claim_amount?: number | string;
  amount_received?: number | string;
  pending_amount?: number | string;
  status: string;
  application_ref?: string | null;
  remarks?: string | null;
}

const SUBSIDY_STATUSES = [
  'DRAFT',
  'APPLIED',
  'UNDER_VERIFICATION',
  'APPROVED',
  'PARTIALLY_RECEIVED',
  'RECEIVED',
  'REJECTED',
];

export default function SubsidiesPage() {
  const { user } = useAuth();
  const canAccess = user?.role === 'owner' || user?.role === 'staff';
  const toast = useToast();
  const [claims, setClaims] = useState<SubsidyClaim[]>([]);
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    equipmentId: '',
    schemeName: 'SMAM Farm Machinery Subsidy (40%)',
    eligibilityBasis: 'Custom Hiring Centre equipment purchase under 40% subsidy scheme',
    purchaseCost: '',
    subsidyPercent: '40',
    applicationRef: '',
    remarks: '',
  });

  const [editTarget, setEditTarget] = useState<SubsidyClaim | null>(null);
  const [editForm, setEditForm] = useState({ status: 'APPLIED', amountReceived: '', applicationRef: '', remarks: '' });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cl, eq] = await Promise.all([
        apiRequest<SubsidyClaim[]>('/api/subsidies'),
        apiRequest<Equipment[]>('/api/equipment'),
      ]);
      setClaims(Array.isArray(cl) ? cl : []);
      setEquipment(Array.isArray(eq) ? eq : []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load subsidy claims');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (canAccess) load();
    else setLoading(false);
  }, [canAccess, load]);

  if (!canAccess) {
    return (
      <Card className="p-8 text-center">
        <h2 className="text-lg font-semibold text-slate-900">Access Restricted</h2>
        <p className="text-sm text-slate-500 mt-1">Subsidy claim tracking is available to owners and accountants.</p>
      </Card>
    );
  }

  const totalClaimed = claims.reduce((sum, c) => sum + Number(c.claim_amount ?? 0), 0);
  const totalReceived = claims.reduce((sum, c) => sum + Number(c.amount_received ?? 0), 0);
  const totalPending = claims.reduce((sum, c) => sum + Number(c.pending_amount ?? 0), 0);

  const onCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/subsidies', {
        method: 'POST',
        body: {
          equipmentId: form.equipmentId,
          schemeName: form.schemeName.trim(),
          eligibilityBasis: form.eligibilityBasis.trim(),
          purchaseCost: Number(form.purchaseCost),
          subsidyPercent: Number(form.subsidyPercent || 40),
          applicationRef: form.applicationRef.trim() || null,
          remarks: form.remarks.trim() || null,
        },
      });
      toast.success('Subsidy claim created');
      setCreateOpen(false);
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to create subsidy claim');
    } finally {
      setSaving(false);
    }
  };

  const onUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setSaving(true);
    try {
      await apiRequest(`/api/subsidies/${editTarget.id}`, {
        method: 'PATCH',
        body: {
          status: editForm.status,
          amountReceived: editForm.amountReceived !== '' ? Number(editForm.amountReceived) : undefined,
          applicationRef: editForm.applicationRef.trim() || null,
          remarks: editForm.remarks.trim() || null,
        },
      });
      toast.success('Subsidy claim updated');
      setEditTarget(null);
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to update subsidy claim');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Subsidy Claims"
        subtitle="Track 40% government machinery subsidy applications, approvals and received amounts"
        actions={
          <button
            type="button"
            onClick={() => {
              setForm((f) => ({ ...f, equipmentId: equipment[0]?.id || '' }));
              setCreateOpen(true);
            }}
            className={btnPrimary}
          >
            <Plus className="w-4 h-4" /> New Claim
          </button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Total Claimed" value={`₹${totalClaimed.toFixed(0)}`} icon={Landmark} tone="blue" hint={`${claims.length} claim(s)`} />
        <StatCard label="Received" value={`₹${totalReceived.toFixed(0)}`} icon={CheckCircle2} tone="green" hint="Credited subsidy" />
        <StatCard label="Pending" value={`₹${totalPending.toFixed(0)}`} icon={Clock} tone="amber" hint="Awaiting disbursement" />
      </div>

      <Card>
        {loading ? (
          <LoadingState label="Loading subsidy claims..." />
        ) : error ? (
          <ErrorState message={error} onRetry={load} />
        ) : claims.length === 0 ? (
          <EmptyState title="No subsidy claims yet" description="Register a 40% subsidy claim for a harvester or tractor purchase." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50/80 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="px-6 py-3">Claim / Scheme</th>
                  <th className="px-4 py-3">Equipment</th>
                  <th className="px-4 py-3 text-right">Purchase Cost</th>
                  <th className="px-4 py-3 text-right">Claimed</th>
                  <th className="px-4 py-3 text-right">Received</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {claims.map((c) => (
                  <tr key={c.id} className="hover:bg-emerald-50/20">
                    <td className="px-6 py-3.5">
                      <p className="font-medium text-slate-900">{c.scheme_name ?? c.schemeName}</p>
                      <p className="text-xs text-slate-500">{c.claim_code ?? c.claimCode}{c.application_ref ? ` · Ref: ${c.application_ref}` : ''}</p>
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">{c.equipment_name ?? c.equipmentName ?? '—'}</td>
                    <td className="px-4 py-3.5 text-right tabular-nums">₹{Number(c.purchase_cost ?? 0).toFixed(0)}</td>
                    <td className="px-4 py-3.5 text-right tabular-nums font-medium">₹{Number(c.claim_amount ?? 0).toFixed(0)}</td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-emerald-700 font-semibold">₹{Number(c.amount_received ?? 0).toFixed(0)}</td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={c.status === 'RECEIVED' ? 'paid' : c.status === 'REJECTED' ? 'cancelled' : 'warning'} label={c.status.replace(/_/g, ' ')} />
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setEditTarget(c);
                          setEditForm({
                            status: c.status,
                            amountReceived: String(c.amount_received ?? 0),
                            applicationRef: c.application_ref || '',
                            remarks: c.remarks || '',
                          });
                        }}
                        className={btnSecondary}
                      >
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

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="New Subsidy Claim">
        <form onSubmit={onCreate} className="space-y-4">
          <InputField label="Equipment" required>
            <select required value={form.equipmentId} onChange={(e) => setForm({ ...form, equipmentId: e.target.value })} className={inputCls}>
              {equipment.map((eq) => (
                <option key={eq.id} value={eq.id}>{eq.name}</option>
              ))}
            </select>
          </InputField>
          <InputField label="Scheme Name" required>
            <input required value={form.schemeName} onChange={(e) => setForm({ ...form, schemeName: e.target.value })} className={inputCls} />
          </InputField>
          <InputField label="Eligibility Basis" required>
            <textarea required rows={2} value={form.eligibilityBasis} onChange={(e) => setForm({ ...form, eligibilityBasis: e.target.value })} className={inputCls} />
          </InputField>
          <div className="grid grid-cols-2 gap-4">
            <InputField label="Purchase Cost (₹)" required>
              <input required type="number" min="1" value={form.purchaseCost} onChange={(e) => setForm({ ...form, purchaseCost: e.target.value })} className={inputCls} />
            </InputField>
            <InputField label="Subsidy %">
              <input type="number" min="1" max="100" value={form.subsidyPercent} onChange={(e) => setForm({ ...form, subsidyPercent: e.target.value })} className={inputCls} />
            </InputField>
          </div>
          <InputField label="Application Reference">
            <input value={form.applicationRef} onChange={(e) => setForm({ ...form, applicationRef: e.target.value })} className={inputCls} placeholder="Govt portal reference #" />
          </InputField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Create Claim
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(editTarget)} onClose={() => setEditTarget(null)} title={`Update Claim — ${editTarget?.claim_code ?? editTarget?.claimCode ?? ''}`}>
        <form onSubmit={onUpdate} className="space-y-4">
          <InputField label="Status" required>
            <select value={editForm.status} onChange={(e) => setEditForm({ ...editForm, status: e.target.value })} className={inputCls}>
              {SUBSIDY_STATUSES.map((s) => (
                <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
              ))}
            </select>
          </InputField>
          <InputField label="Amount Received (₹)">
            <input type="number" min="0" step="0.01" value={editForm.amountReceived} onChange={(e) => setEditForm({ ...editForm, amountReceived: e.target.value })} className={inputCls} />
          </InputField>
          <InputField label="Application Reference">
            <input value={editForm.applicationRef} onChange={(e) => setEditForm({ ...editForm, applicationRef: e.target.value })} className={inputCls} />
          </InputField>
          <InputField label="Remarks">
            <textarea rows={2} value={editForm.remarks} onChange={(e) => setEditForm({ ...editForm, remarks: e.target.value })} className={inputCls} />
          </InputField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditTarget(null)} className={btnSecondary}>Cancel</button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Changes
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
