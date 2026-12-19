'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, AlertTriangle, CalendarClock, Loader2, Phone, MessageCircle, Bell } from 'lucide-react';
import { apiRequest, ApiError } from '@/lib/api';
import { formatDateTime, formatINR, localInputToISO, toLocalDateTimeInput } from '@/lib/format';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import type { Booking, Equipment, MaintenanceKind, MaintenanceRecord, Operator } from '@/types';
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

const EVENT_TYPES: Record<MaintenanceKind, { type: string; label: string }> = {
  service: { type: 'PREVENTIVE', label: 'Routine Service' },
  breakdown: { type: 'BREAKDOWN', label: 'Breakdown (machine becomes unavailable)' },
  repair: { type: 'REPAIR', label: 'Repair Complete (machine becomes available)' },
};

export default function MaintenancePage() {
  const { isManager } = useAuth();
  const toast = useToast();
  const [records, setRecords] = useState<MaintenanceRecord[]>([]);
  const [alerts, setAlerts] = useState<Booking[]>([]);
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [operators, setOperators] = useState<Operator[]>([]);
  const [filterEq, setFilterEq] = useState('');
  const [filterKind, setFilterKind] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    equipment_id: '',
    kind: 'service' as MaintenanceKind,
    mechanic: '',
    cost_rupees: '0',
    at_engine_hours: '',
    notes: '',
    set_maintenance: false,
  });

  const [reschedTarget, setReschedTarget] = useState<Booking | null>(null);
  const [reschedForm, setReschedForm] = useState({ start_at: '', end_at: '', equipment_id: '', operator_id: '' });
  const [notifyingId, setNotifyingId] = useState<string | null>(null);

  const onNotifyWaitingFarmer = async (bk: Booking) => {
    setNotifyingId(bk.id);
    try {
      await apiRequest('/api/notifications', {
        method: 'POST',
        body: {
          type: 'MACHINE_BREAKDOWN',
          channel: 'IN_APP',
          recipientFarmerId: bk.farmer_id || null,
          recipientPhone: bk.farmer_phone || null,
          title: `Delay Alert: ${bk.equipment_name}`,
          message: `Namaste ${bk.farmer_name}, ${bk.equipment_name} is temporarily under repair. Your booking ${bk.code} may be rescheduled — our team will confirm the new slot shortly.`,
        },
      });
      toast.success(`Breakdown alert queued for ${bk.farmer_name}`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to send alert');
    } finally {
      setNotifyingId(null);
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (filterEq) qs.set('equipment_id', filterEq);
      if (filterKind) qs.set('kind', filterKind);
      const reqs: Promise<unknown>[] = [
        apiRequest<MaintenanceRecord[]>(`/api/maintenance?${qs.toString()}`),
        apiRequest<Equipment[]>('/api/equipment'),
        apiRequest<Operator[]>('/api/operators'),
      ];
      if (isManager) reqs.push(apiRequest<Booking[]>('/api/alerts/maintenance'));
      const res = await Promise.all(reqs);
      setRecords(res[0] as MaintenanceRecord[]);
      setEquipment(res[1] as Equipment[]);
      setOperators(res[2] as Operator[]);
      if (isManager) setAlerts(res[3] as Booking[]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load maintenance history');
    } finally {
      setLoading(false);
    }
  }, [filterEq, filterKind, isManager]);

  useEffect(() => {
    load();
  }, [load]);

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault();
    // A breakdown, or a service in the workshop, keeps the machine unavailable until it is repaired
    const takesOffRoad = form.kind === 'breakdown' || (form.kind === 'service' && form.set_maintenance);
    setSaving(true);
    try {
      await apiRequest('/api/maintenance', {
        method: 'POST',
        body: {
          equipmentId: form.equipment_id,
          maintenanceType: EVENT_TYPES[form.kind].type,
          problemDescription: form.notes.trim(),
          assignedMechanic: form.mechanic.trim() || null,
          laborCost: Number(form.cost_rupees || 0),
          meterReadingAtReport: form.at_engine_hours ? Number(form.at_engine_hours) : null,
          completed: !takesOffRoad,
        },
      });
      toast.success(
        form.kind === 'breakdown'
          ? 'Breakdown logged. Machine moved to maintenance and affected bookings flagged.'
          : form.kind === 'repair'
          ? 'Repair recorded. Equipment returned to available status.'
          : 'Service record saved.'
      );
      setOpen(false);
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to log maintenance');
    } finally {
      setSaving(false);
    }
  };

  const openReschedule = (bk: Booking) => {
    setReschedTarget(bk);
    setReschedForm({
      start_at: toLocalDateTimeInput(bk.start_at),
      end_at: toLocalDateTimeInput(bk.end_at),
      equipment_id: equipment.find((x) => x.status === 'available' && x.category === bk.equipment_category)?.id || '',
      operator_id: bk.operator_id || '',
    });
  };

  const onReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reschedTarget) return;
    setSaving(true);
    try {
      await apiRequest(`/api/scheduling/allocations/${reschedTarget.allocation_id}/reschedule`, {
        method: 'PATCH',
        body: {
          scheduledStart: localInputToISO(reschedForm.start_at),
          scheduledEnd: localInputToISO(reschedForm.end_at),
          equipmentId: reschedForm.equipment_id,
          operatorId: reschedForm.operator_id,
          reason: 'Rescheduled from the maintenance page',
        },
      });
      toast.success('Affected booking rescheduled!');
      setReschedTarget(null);
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to reschedule booking');
    } finally {
      setSaving(false);
    }
  };

  const compatibleEquipment = reschedTarget
    ? equipment.filter((eq) => eq.status === 'available' && eq.category === reschedTarget.equipment_category)
    : equipment;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Maintenance & Breakdowns"
        subtitle="Track servicing, breakdowns, repairs and reschedule affected confirmed bookings"
        actions={
          isManager && (
            <button
              type="button"
              onClick={() => {
                setForm({
                  equipment_id: equipment[0]?.id || '',
                  kind: 'service',
                  mechanic: '',
                  cost_rupees: '0',
                  at_engine_hours: '',
                  notes: '',
                  set_maintenance: false,
                });
                setOpen(true);
              }}
              className={btnPrimary}
            >
              <Plus className="w-4 h-4" />
              Log Maintenance
            </button>
          )
        }
      />

      {/* Alerts panel */}
      {isManager && alerts.length > 0 && (
        <Card className="p-5 border-rose-200 bg-rose-50/50 space-y-3">
          <div className="flex items-center gap-2 text-rose-800">
            <AlertTriangle className="w-5 h-5" />
            <h2 className="font-semibold text-sm">
              Confirmed Bookings Affected by Breakdowns ({alerts.length})
            </h2>
          </div>
          <div className="space-y-2">
            {alerts.map((bk) => (
              <div key={bk.id} className="bg-white rounded-xl border border-rose-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-sm">
                  <p className="font-semibold text-slate-900">
                    Booking {bk.code} — {bk.equipment_name} <span className="text-xs font-normal text-rose-600">({bk.equipment_status})</span>
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {bk.farmer_name} ({bk.farmer_village}) · {bk.farmer_phone} · {formatDateTime(bk.start_at)} → {formatDateTime(bk.end_at)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {bk.farmer_phone && (
                    <>
                      <a
                        href={`tel:+91${String(bk.farmer_phone).replace(/\D/g, '').slice(-10)}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Phone className="w-3.5 h-3.5" /> Call
                      </a>
                      <a
                        href={`https://wa.me/91${String(bk.farmer_phone).replace(/\D/g, '').slice(-10)}?text=${encodeURIComponent(
                          `Namaste ${bk.farmer_name}, ${bk.equipment_name} has a temporary breakdown. Your booking ${bk.code} will be updated/rescheduled shortly.`,
                        )}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
                      >
                        <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                      </a>
                    </>
                  )}
                  <button
                    type="button"
                    disabled={notifyingId === bk.id}
                    onClick={() => onNotifyWaitingFarmer(bk)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-xs font-medium text-amber-800 hover:bg-amber-100 cursor-pointer"
                  >
                    {notifyingId === bk.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Bell className="w-3.5 h-3.5" />}
                    Notify
                  </button>
                  {bk.status === 'confirmed' ? (
                    <button type="button" onClick={() => openReschedule(bk)} className={`${btnPrimary} text-xs py-1.5`}>
                      <CalendarClock className="w-4 h-4" />
                      Reschedule Booking
                    </button>
                  ) : (
                    <StatusBadge status="overdue" label="In Progress" />
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card className="p-4 flex flex-col sm:flex-row gap-3">
        <select value={filterEq} onChange={(e) => setFilterEq(e.target.value)} className={`${inputCls} sm:w-64`}>
          <option value="">All equipment</option>
          {equipment.map((eq) => (
            <option key={eq.id} value={eq.id}>
              {eq.name}
            </option>
          ))}
        </select>
        <select value={filterKind} onChange={(e) => setFilterKind(e.target.value)} className={`${inputCls} sm:w-44`}>
          <option value="">All types</option>
          <option value="service">Service</option>
          <option value="breakdown">Breakdown</option>
          <option value="repair">Repair</option>
        </select>
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <LoadingState label="Loading maintenance history..." />
        ) : error ? (
          <div className="p-6">
            <ErrorState message={error} onRetry={load} />
          </div>
        ) : records.length === 0 ? (
          <EmptyState title="No maintenance records" description="Log equipment servicing, breakdowns and repairs to build fleet history." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50/80 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="px-6 py-3">Date</th>
                  <th className="px-4 py-3">Equipment</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Mechanic</th>
                  <th className="px-4 py-3 text-right">Engine Hrs</th>
                  <th className="px-4 py-3 text-right">Cost</th>
                  <th className="px-6 py-3">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {records.map((m) => (
                  <tr key={m.id} className="hover:bg-emerald-50/30">
                    <td className="px-6 py-3.5 text-xs text-slate-600 whitespace-nowrap">{formatDateTime(m.recorded_at)}</td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-slate-900">{m.equipment_name}</p>
                      <p className="text-xs text-slate-400">{m.registration_number || 'No reg #'}</p>
                    </td>
                    <td className="px-4 py-3.5"><StatusBadge status={m.kind} /></td>
                    <td className="px-4 py-3.5 text-slate-700">{m.mechanic || '—'}</td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-xs text-slate-600">
                      {m.at_engine_hours ? `${Number(m.at_engine_hours).toFixed(1)} hrs` : '—'}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums font-medium text-slate-900">
                      {formatINR(m.cost_paise, true)}
                    </td>
                    <td className="px-6 py-3.5 text-xs text-slate-600 max-w-xs">{m.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="Record Maintenance Event">
        <form onSubmit={onSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <InputField label="Equipment" required>
              <select
                required
                value={form.equipment_id}
                onChange={(e) => setForm({ ...form, equipment_id: e.target.value })}
                className={inputCls}
              >
                {equipment.map((eq) => (
                  <option key={eq.id} value={eq.id}>
                    {eq.name} [{eq.status}]
                  </option>
                ))}
              </select>
            </InputField>
            <InputField label="Event Type" required>
              <select
                value={form.kind}
                onChange={(e) => setForm({ ...form, kind: e.target.value as MaintenanceKind })}
                className={inputCls}
              >
                {Object.entries(EVENT_TYPES).map(([kind, { label }]) => (
                  <option key={kind} value={kind}>
                    {label}
                  </option>
                ))}
              </select>
            </InputField>
          </div>
          {form.kind === 'service' && (
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={form.set_maintenance}
                onChange={(e) => setForm({ ...form, set_maintenance: e.target.checked })}
                className="rounded border-slate-300 text-emerald-700"
              />
              Mark equipment as under maintenance and flag affected bookings
            </label>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <InputField label="Mechanic / Garage">
              <input
                value={form.mechanic}
                onChange={(e) => setForm({ ...form, mechanic: e.target.value })}
                className={inputCls}
                placeholder="Shankar Garage"
              />
            </InputField>
            <InputField label="Cost (₹)">
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.cost_rupees}
                onChange={(e) => setForm({ ...form, cost_rupees: e.target.value })}
                className={inputCls}
              />
            </InputField>
            <InputField label="Engine Hours">
              <input
                type="number"
                min="0"
                step="0.1"
                value={form.at_engine_hours}
                onChange={(e) => setForm({ ...form, at_engine_hours: e.target.value })}
                className={inputCls}
              />
            </InputField>
          </div>
          <InputField label="Notes / Work Details" required>
            <textarea
              required
              minLength={3}
              rows={3}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className={inputCls}
              placeholder="Parts replaced, issue description..."
            />
          </InputField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpen(false)} className={btnSecondary}>
              Cancel
            </button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Record
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(reschedTarget)}
        onClose={() => setReschedTarget(null)}
        title={`Reschedule Booking ${reschedTarget?.code}`}
        subtitle="Select compatible available equipment and new slot; agreed rate stays unchanged"
      >
        <form onSubmit={onReschedule} className="space-y-4">
          <InputField label="Replacement Equipment" required>
            <select
              required
              value={reschedForm.equipment_id}
              onChange={(e) => setReschedForm({ ...reschedForm, equipment_id: e.target.value })}
              className={inputCls}
            >
              <option value="">Select compatible available machine</option>
              {compatibleEquipment.map((eq) => (
                <option key={eq.id} value={eq.id}>
                  {eq.name}
                </option>
              ))}
            </select>
          </InputField>
          <InputField label="Operator" required>
            <select
              required
              value={reschedForm.operator_id}
              onChange={(e) => setReschedForm({ ...reschedForm, operator_id: e.target.value })}
              className={inputCls}
            >
              <option value="">Select operator</option>
              {operators
                .filter((o) => o.active)
                .map((op) => (
                  <option key={op.id} value={op.id}>
                    {op.name}
                  </option>
                ))}
            </select>
          </InputField>
          <div className="grid grid-cols-2 gap-4">
            <InputField label="New Start" required>
              <input
                required
                type="datetime-local"
                value={reschedForm.start_at}
                onChange={(e) => setReschedForm({ ...reschedForm, start_at: e.target.value })}
                className={inputCls}
              />
            </InputField>
            <InputField label="New End" required>
              <input
                required
                type="datetime-local"
                value={reschedForm.end_at}
                onChange={(e) => setReschedForm({ ...reschedForm, end_at: e.target.value })}
                className={inputCls}
              />
            </InputField>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setReschedTarget(null)} className={btnSecondary}>
              Cancel
            </button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Confirm Reschedule
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
