'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Phone, Pencil, Trash2, Calendar, Loader2 } from 'lucide-react';
import { apiRequest, ApiError, cleanMobile } from '@/lib/api';
import { formatDateTime, formatINR, paiseToRupees } from '@/lib/format';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { WAGE_FIELDS, WAGE_UNITS } from '@/lib/wages';
import type { Booking, Operator, WageType } from '@/types';
import {
  PageHeader,
  Card,
  Modal,
  ConfirmDialog,
  StatusBadge,
  LoadingState,
  ErrorState,
  EmptyState,
  InputField,
  inputCls,
  btnPrimary,
  btnSecondary,
} from '@/components/ui';

const EMPTY_FORM = { name: '', phone: '', active: true, wage_type: 'HOURLY' as WageType, wage_rupees: '' };

export default function OperatorsPage() {
  const { isManager } = useAuth();
  const toast = useToast();
  const [operators, setOperators] = useState<Operator[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Operator | null>(null);
  const [saving, setSaving] = useState(false);
   const [form, setForm] = useState(EMPTY_FORM);

  const [schedOpen, setSchedOpen] = useState(false);
  const [schedOperator, setSchedOperator] = useState<Operator | null>(null);
  const [schedules, setSchedules] = useState<Booking[]>([]);
  const [schedLoading, setSchedLoading] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Operator | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setOperators(await apiRequest<Operator[]>('/api/operators'));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load operators');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const openEdit = (op: Operator) => {
    setEditing(op);
    setForm({
      name: op.name,
      phone: op.phone || '',
      active: op.active,
      wage_type: op.wage_type,
      wage_rupees: paiseToRupees(op.wage_rate_paise),
    });
    setFormOpen(true);
  };

  const openSchedule = async (op: Operator) => {
    setSchedOperator(op);
    setSchedOpen(true);
    setSchedLoading(true);
    try {
      const bookings = await apiRequest<Booking[]>(`/api/bookings?operator_id=${op.id}`);
      setSchedules(bookings.filter((bk) => ['confirmed', 'in_progress'].includes(bk.status)));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to load schedule');
      setSchedOpen(false);
    } finally {
      setSchedLoading(false);
    }
  };

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = {
      fullName: form.name.trim(),
      mobileNumber: cleanMobile(form.phone),
      employmentStatus: form.active ? 'ACTIVE' : 'INACTIVE',
      isAvailable: form.active,
      wageType: form.wage_type,
      [WAGE_FIELDS[form.wage_type]]: Number(form.wage_rupees),
    };
    setSaving(true);
    try {
      if (editing) {
        await apiRequest(`/api/operators/${editing.id}`, { method: 'PATCH', body });
        toast.success('Operator updated');
      } else {
        await apiRequest('/api/operators', { method: 'POST', body });
        toast.success('Operator added');
      }
      setFormOpen(false);
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to save operator');
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/operators/${deleteTarget.id}`, { method: 'DELETE' });
      toast.success('Operator deleted');
      setDeleteTarget(null);
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Cannot delete operator');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Operators"
        subtitle="Manage machine operators, assignments and conflict-free schedules"
        actions={
          isManager && (
            <button type="button" onClick={openCreate} className={btnPrimary}>
              <Plus className="w-4 h-4" />
              Add Operator
            </button>
          )
        }
      />

      {loading ? (
        <LoadingState label="Loading operators..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : operators.length === 0 ? (
        <Card>
          <EmptyState
            title="No operators found"
            description="Add drivers and machine operators to assign them to confirmed bookings."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {operators.map((op) => (
            <Card key={op.id} className="p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-800 font-bold text-sm flex items-center justify-center shrink-0">
                      {op.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-semibold text-slate-900 truncate">{op.name}</h3>
                      <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                        <Phone className="w-3 h-3" />
                        {op.phone || 'No phone recorded'}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {Number(op.wage_rate_paise) > 0
                          ? `${formatINR(op.wage_rate_paise, true)} per ${WAGE_UNITS[op.wage_type]}`
                          : 'Pay rate not set'}
                      </p>
                    </div>
                  </div>
                  <StatusBadge status={op.active ? 'active' : 'inactive'} />
                </div>

                {op.linked_user_email && (
                  <p className="mt-2.5 text-xs text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-lg px-2.5 py-1 truncate">
                    Login: {op.linked_user_email}
                  </p>
                )}

                <div className="grid grid-cols-2 gap-3 mt-4 text-xs">
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="text-slate-500">Active Slots</p>
                    <p className="text-lg font-bold text-slate-900 mt-0.5">{op.active_bookings_count ?? 0}</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <p className="text-slate-500">Jobs Done</p>
                    <p className="text-lg font-bold text-emerald-700 mt-0.5">{op.completed_jobs_count ?? 0}</p>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <button type="button" onClick={() => openSchedule(op)} className={`${btnSecondary} py-1.5 px-3 text-xs`}>
                  <Calendar className="w-3.5 h-3.5" />
                  View Schedule
                </button>
                {isManager && (
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(op)}
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(op)}
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editing ? 'Edit Operator' : 'Add Operator'}>
        <form onSubmit={onSave} className="space-y-4">
          <InputField label="Operator Name" required>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className={inputCls}
              placeholder="Ramesh Yadav"
            />
          </InputField>
          <InputField label="Phone Number" required>
            <input
              required
              type="tel"
              minLength={10}
              maxLength={20}
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className={inputCls}
              placeholder="9893012001"
            />
          </InputField>
          <div className="grid grid-cols-2 gap-3">
            <InputField label="Paid By" required>
              <select
                value={form.wage_type}
                onChange={(e) => setForm({ ...form, wage_type: e.target.value as WageType })}
                className={inputCls}
              >
                <option value="HOURLY">Hour</option>
                <option value="DAILY">Day</option>
                <option value="MONTHLY_SALARY">Month</option>
              </select>
            </InputField>
            <InputField label={`Pay per ${WAGE_UNITS[form.wage_type]} (₹)`} required>
              <input
                required
                type="number"
                min="1"
                step="0.01"
                value={form.wage_rupees}
                onChange={(e) => setForm({ ...form, wage_rupees: e.target.value })}
                className={inputCls}
                placeholder={form.wage_type === 'HOURLY' ? '120' : form.wage_type === 'DAILY' ? '650' : '18000'}
              />
            </InputField>
          </div>
          <p className="text-xs text-slate-500">A new rate applies to jobs completed from now on.</p>
          <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm({ ...form, active: e.target.checked })}
              className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
            />
            Active (available for booking assignments)
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setFormOpen(false)} className={btnSecondary}>
              Cancel
            </button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {editing ? 'Save Changes' : 'Add Operator'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={schedOpen}
        onClose={() => setSchedOpen(false)}
        title={`Schedule — ${schedOperator?.name || ''}`}
        subtitle="Confirmed and in-progress bookings assigned to this operator"
        size="lg"
      >
        {schedLoading ? (
          <LoadingState label="Loading schedule..." />
        ) : schedules.length === 0 ? (
          <EmptyState title="No active assignments" description="This operator has no upcoming confirmed bookings." />
        ) : (
          <div className="space-y-3">
            {schedules.map((bk) => (
              <div key={bk.id} className="rounded-xl border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                <div>
                  <p className="font-semibold text-slate-900">
                    {bk.code} · {bk.equipment_name}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {bk.farmer_name} ({bk.farmer_village}) · {formatDateTime(bk.start_at)} → {formatDateTime(bk.end_at)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {bk.needs_rescheduling && <StatusBadge status="overdue" label="Reschedule" />}
                  <StatusBadge status={bk.status} />
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Operator"
        message={`Delete operator "${deleteTarget?.name}"? Operators with historical bookings cannot be deleted — deactivate them instead.`}
        confirmLabel="Delete"
        loading={deleting}
        onConfirm={onDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
