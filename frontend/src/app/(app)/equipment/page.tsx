'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Search, Pencil, Trash2, Tractor, AlertTriangle, Loader2 } from 'lucide-react';
import { apiRequest, ApiError } from '@/lib/api';
import { formatINR, labelize } from '@/lib/format';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import type { BillingUnit, Equipment, EquipmentCategory, EquipmentStatus } from '@/types';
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

const BACKEND_STATUS: Record<EquipmentStatus, string> = {
  available: 'AVAILABLE',
  maintenance: 'UNDER_MAINTENANCE',
  retired: 'OUT_OF_SERVICE',
};

export default function EquipmentPage() {
  const { isManager } = useAuth();
  const toast = useToast();
  const [items, setItems] = useState<Equipment[]>([]);
  const [categories, setCategories] = useState<EquipmentCategory[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Equipment | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    category_id: '',
    registration_number: '',
    billing_unit: 'hour' as BillingUnit,
    rate_rupees: '',
    status: 'available' as EquipmentStatus,
    engine_hours: '0',
    service_due_hours: '',
  });
  const [deleteTarget, setDeleteTarget] = useState<Equipment | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (statusFilter) qs.set('status', statusFilter);
      if (categoryFilter) qs.set('category', categoryFilter);
      const [list, cats] = await Promise.all([
        apiRequest<Equipment[]>(`/api/equipment?${qs.toString()}`),
        apiRequest<EquipmentCategory[]>('/api/equipment/categories'),
      ]);
      setItems(list);
      setCategories(cats);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load equipment');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, categoryFilter]);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  // The rate belongs to the category, so every machine in it shares the rate
  const rateOf = (categoryId: string) => {
    const category = categories.find((c) => c.id === categoryId);
    return {
      billing_unit: (category?.billingUnit?.toLowerCase() || 'hour') as BillingUnit,
      rate_rupees: String(Number(category?.rateAmount ?? 0)),
    };
  };

  const openCreate = () => {
    const categoryId = (categories.find((c) => c.code === 'TRACTOR') || categories[0])?.id || '';
    setEditing(null);
    setForm({
      name: '',
      category_id: categoryId,
      registration_number: '',
      ...rateOf(categoryId),
      status: 'available',
      engine_hours: '0',
      service_due_hours: '',
    });
    setFormOpen(true);
  };

  const openEdit = (eq: Equipment) => {
    setEditing(eq);
    setForm({
      name: eq.name,
      category_id: eq.category_id,
      registration_number: eq.registration_number || '',
      ...rateOf(eq.category_id),
      status: eq.status,
      engine_hours: String(Number(eq.engine_hours)),
      service_due_hours: eq.service_due_hours ? String(Number(eq.service_due_hours)) : '',
    });
    setFormOpen(true);
  };

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        registrationNumber: form.registration_number.trim() || (editing ? '' : null),
        hourMeterReading: Number(form.engine_hours || 0),
        ...(form.service_due_hours ? { nextServiceDueHours: Number(form.service_due_hours) } : {}),
      };
      if (editing) {
        // A rented machine also shows as "available" here, so only send a status the user changed
        const status = form.status !== editing.status ? { status: BACKEND_STATUS[form.status] } : {};
        await apiRequest(`/api/equipment/${editing.id}`, { method: 'PATCH', body: { ...payload, ...status } });
      } else {
        await apiRequest('/api/equipment', { method: 'POST', body: { ...payload, categoryId: form.category_id } });
      }

      const current = rateOf(form.category_id);
      if (
        selectedCategory?.rentalServiceId &&
        (Number(current.rate_rupees) !== Number(form.rate_rupees) || current.billing_unit !== form.billing_unit)
      ) {
        await apiRequest('/api/bookings/rate-cards', {
          method: 'POST',
          body: {
            rentalServiceId: selectedCategory.rentalServiceId,
            billingUnit: form.billing_unit.toUpperCase(),
            rateAmount: Number(form.rate_rupees),
            depositAmount: Number(selectedCategory.depositAmount ?? 0),
          },
        });
      }
      toast.success(editing ? 'Equipment updated. Existing bookings keep their agreed rates.' : 'Equipment added to fleet');
      setFormOpen(false);
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to save equipment');
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/equipment/${deleteTarget.id}`, { method: 'DELETE' });
      toast.success('Equipment deleted');
      setDeleteTarget(null);
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Cannot delete equipment');
    } finally {
      setDeleting(false);
    }
  };

  const selectedCategory = categories.find((c) => c.id === form.category_id);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Equipment Fleet"
        subtitle="Manage tractors, seed drills, combine harvesters, straw reapers, rates and availability"
        actions={
          isManager && (
            <button type="button" onClick={openCreate} className={btnPrimary}>
              <Plus className="w-4 h-4" />
              Add Equipment
            </button>
          )
        }
      />

      <Card className="p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by machine name, category or registration..."
            className={`${inputCls} pl-9`}
          />
        </div>
        <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className={`${inputCls} sm:w-48`}>
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.name}>
              {c.name}
            </option>
          ))}
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={`${inputCls} sm:w-44`}>
          <option value="">All statuses</option>
          <option value="available">Available</option>
          <option value="rented">Rented</option>
          <option value="maintenance">Maintenance</option>
          <option value="retired">Retired</option>
        </select>
      </Card>

      {loading ? (
        <LoadingState label="Loading equipment fleet..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : items.length === 0 ? (
        <Card>
          <EmptyState
            title="No equipment matches your filters"
            description="Add machinery to your fleet to start taking bookings."
            action={
              isManager && (
                <button type="button" onClick={openCreate} className={btnPrimary}>
                  <Plus className="w-4 h-4" /> Add Equipment
                </button>
              )
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {items.map((eq) => {
            const effStatus = eq.effective_status || eq.status;
            return (
              <Card key={eq.id} className="p-5 flex flex-col justify-between gap-4 hover:border-emerald-300 transition-colors">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-100 shrink-0">
                        <Tractor className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-semibold text-slate-900 truncate">{eq.name}</h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {labelize(eq.category)}
                          {eq.registration_number ? ` · ${eq.registration_number}` : ''}
                        </p>
                      </div>
                    </div>
                    <StatusBadge status={effStatus} />
                  </div>

                  {eq.service_overdue && (
                    <div className="mt-3 flex items-center gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-1.5 text-xs text-amber-800">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>Service overdue ({Number(eq.engine_hours).toFixed(0)} / {Number(eq.service_due_hours).toFixed(0)} hrs)</span>
                    </div>
                  )}

                  {effStatus === 'rented' && eq.current_farmer_name && (
                    <p className="mt-2.5 text-xs text-sky-700 bg-sky-50 border border-sky-100 rounded-lg px-3 py-1.5">
                      Currently in field with <span className="font-semibold">{eq.current_farmer_name}</span>
                    </p>
                  )}

                  <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl bg-slate-50 p-3">
                      <p className="text-slate-500">Rental Rate</p>
                      <p className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
                        {formatINR(eq.rate_paise, true)}
                        <span className="text-xs font-normal text-slate-500">/{eq.billing_unit}</span>
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3">
                      <p className="text-slate-500">Engine Meter</p>
                      <p className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
                        {Number(eq.engine_hours).toFixed(1)} <span className="text-xs font-normal text-slate-500">hrs</span>
                      </p>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <span>
                    {eq.completed_jobs ?? 0} job{eq.completed_jobs === 1 ? '' : 's'} · Fuel {formatINR(eq.total_fuel_cost_paise ?? 0, true)}
                  </span>
                  {isManager && (
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(eq)}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        title="Edit equipment"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(eq)}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                        title="Delete equipment"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Equipment' : 'Add Equipment'}
        subtitle="A new rate only applies to new bookings"
      >
        <form onSubmit={onSave} className="space-y-4">
          <InputField label="Equipment Name" required>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className={inputCls}
              placeholder="Mahindra 575 DI Tractor + Rotavator"
            />
          </InputField>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <InputField label="Category" required>
              <select
                value={form.category_id}
                disabled={Boolean(editing)}
                onChange={(e) => setForm({ ...form, category_id: e.target.value, ...rateOf(e.target.value) })}
                className={inputCls}
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </InputField>
            <InputField label="Registration Number">
              <input
                value={form.registration_number}
                onChange={(e) => setForm({ ...form, registration_number: e.target.value })}
                className={inputCls}
                placeholder="MP-09-AG-1001"
              />
            </InputField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <InputField label="Billing Unit" required>
              <select
                value={form.billing_unit}
                onChange={(e) => setForm({ ...form, billing_unit: e.target.value as BillingUnit })}
                className={inputCls}
              >
                <option value="hour">Per Hour</option>
                <option value="acre">Per Acre</option>
                <option value="day">Per Day</option>
              </select>
            </InputField>
            <InputField label="Rental Rate (₹)" required>
              <input
                required
                type="number"
                min="0"
                step="0.01"
                value={form.rate_rupees}
                onChange={(e) => setForm({ ...form, rate_rupees: e.target.value })}
                className={inputCls}
              />
            </InputField>
          </div>
          <p className="text-xs text-slate-500">
            This rate applies to every machine in{' '}
            {selectedCategory?.isSmallTool ? 'the small tool categories' : `the ${selectedCategory?.name} category`}.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <InputField label="Engine Hours">
              <input
                type="number"
                min="0"
                step="0.1"
                value={form.engine_hours}
                onChange={(e) => setForm({ ...form, engine_hours: e.target.value })}
                className={inputCls}
              />
            </InputField>
            <InputField label="Service Due (hrs)">
              <input
                type="number"
                min="0"
                step="0.1"
                value={form.service_due_hours}
                onChange={(e) => setForm({ ...form, service_due_hours: e.target.value })}
                className={inputCls}
                placeholder="1250"
              />
            </InputField>
            {editing && (
              <InputField label="Status">
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as EquipmentStatus })}
                  className={inputCls}
                >
                  <option value="available">Available</option>
                  <option value="maintenance">Maintenance</option>
                  <option value="retired">Retired</option>
                </select>
              </InputField>
            )}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setFormOpen(false)} className={btnSecondary}>
              Cancel
            </button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {editing ? 'Save Changes' : 'Add Equipment'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Equipment"
        message={`Delete "${deleteTarget?.name}"? Equipment with historical bookings, fuel logs, or maintenance records cannot be deleted.`}
        confirmLabel="Delete"
        loading={deleting}
        onConfirm={onDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
