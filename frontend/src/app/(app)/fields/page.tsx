'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Search, Pencil, Trash2, MapPin, Loader2 } from 'lucide-react';
import { apiRequest, ApiError } from '@/lib/api';
import { labelize } from '@/lib/format';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import type { Farmer, Field } from '@/types';
import {
  PageHeader,
  Card,
  Modal,
  ConfirmDialog,
  LoadingState,
  ErrorState,
  EmptyState,
  InputField,
  inputCls,
  btnPrimary,
  btnSecondary,
} from '@/components/ui';

const CROPS = ['soybean', 'wheat', 'others'];

export default function FieldsPage() {
  const { isManager } = useAuth();
  const toast = useToast();
  const [fields, setFields] = useState<Field[]>([]);
  const [farmers, setFarmers] = useState<Farmer[]>([]);
  const [search, setSearch] = useState('');
  const [farmerFilter, setFarmerFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Field | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ farmer_id: '', name: '', village: '', crop: '', area_acres: '' });
  const [deleteTarget, setDeleteTarget] = useState<Field | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (farmerFilter) qs.set('farmer_id', farmerFilter);
      const [fl, fm] = await Promise.all([
        apiRequest<Field[]>(`/api/fields?${qs.toString()}`),
        apiRequest<Farmer[]>('/api/farmers?limit=500'),
      ]);
      setFields(fl);
      setFarmers(fm);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load fields');
    } finally {
      setLoading(false);
    }
  }, [search, farmerFilter]);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    const farmer = farmers[0];
    setForm({ farmer_id: farmer?.id || '', name: '', village: farmer?.village || '', crop: CROPS[0], area_acres: '' });
    setFormOpen(true);
  };

  const openEdit = (fl: Field) => {
    setEditing(fl);
    setForm({
      farmer_id: fl.farmer_id,
      name: fl.name || '',
      village: fl.village,
      crop: fl.crop || 'others',
      area_acres: String(Number(fl.area_acres)),
    });
    setFormOpen(true);
  };

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const area = Number(form.area_acres);
    const payload = {
      name: form.name.trim(),
      village: form.village.trim(),
      cropType: form.crop.toUpperCase(),
      areaValue: area,
      areaUnit: 'ACRE',
    };
    if (!Number.isFinite(area) || area <= 0) {
      toast.error('Area must be greater than 0 acres');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await apiRequest(`/api/fields/${editing.id}`, { method: 'PATCH', body: payload });
        toast.success('Field updated');
      } else {
        await apiRequest('/api/fields', { method: 'POST', body: { ...payload, farmerId: form.farmer_id } });
        toast.success('Field created');
      }
      setFormOpen(false);
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to save field');
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/fields/${deleteTarget.id}`, { method: 'DELETE' });
      toast.success('Field deleted');
      setDeleteTarget(null);
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Cannot delete field');
    } finally {
      setDeleting(false);
    }
  };

  const totalAcres = fields.reduce((acc, f) => acc + Number(f.area_acres || 0), 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Fields"
        subtitle={`Agricultural plots linked to farmers · ${totalAcres.toFixed(2)} total acres listed`}
        actions={
          isManager && (
            <button type="button" onClick={openCreate} className={btnPrimary}>
              <Plus className="w-4 h-4" />
              Add Field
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
            placeholder="Search by plot name, village, crop or farmer..."
            className={`${inputCls} pl-9`}
          />
        </div>
        <select
          value={farmerFilter}
          onChange={(e) => setFarmerFilter(e.target.value)}
          className={`${inputCls} sm:w-64`}
        >
          <option value="">All farmers</option>
          {farmers.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name} ({f.village})
            </option>
          ))}
        </select>
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <LoadingState label="Loading fields..." />
        ) : error ? (
          <div className="p-6">
            <ErrorState message={error} onRetry={load} />
          </div>
        ) : fields.length === 0 ? (
          <EmptyState
            title="No fields found"
            description="Associate plots with farmers to track crop and acreage details."
            action={
              isManager && (
                <button type="button" onClick={openCreate} className={btnPrimary}>
                  <Plus className="w-4 h-4" /> Add Field
                </button>
              )
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50/80 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="px-6 py-3">Plot Name</th>
                  <th className="px-4 py-3">Farmer</th>
                  <th className="px-4 py-3">Village</th>
                  <th className="px-4 py-3">Crop</th>
                  <th className="px-4 py-3 text-right">Area (Acres)</th>
                  {isManager && <th className="px-6 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {fields.map((fl) => (
                  <tr key={fl.id} className="hover:bg-emerald-50/30">
                    <td className="px-6 py-3.5 font-medium text-slate-900">{fl.name}</td>
                    <td className="px-4 py-3.5 text-slate-700">
                      {fl.farmer_name}
                      {fl.farmer_phone && <span className="text-xs text-slate-400 block">{fl.farmer_phone}</span>}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                        {fl.village}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-slate-700">{labelize(fl.crop)}</td>
                    <td className="px-4 py-3.5 text-right tabular-nums font-semibold text-emerald-700">
                      {Number(fl.area_acres).toFixed(2)} ac
                    </td>
                    {isManager && (
                      <td className="px-6 py-3.5">
                        <div className="flex justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(fl)}
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(fl)}
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editing ? 'Edit Field' : 'Add Field'}>
        <form onSubmit={onSave} className="space-y-4">
          {!editing && (
            <InputField label="Farmer" required>
              <select
                required
                value={form.farmer_id}
                onChange={(e) => {
                  const sel = farmers.find((x) => x.id === e.target.value);
                  setForm({
                    ...form,
                    farmer_id: e.target.value,
                    village: sel?.village || '',
                  });
                }}
                className={inputCls}
              >
                <option value="">Select farmer</option>
                {farmers.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} — {f.village}
                  </option>
                ))}
              </select>
            </InputField>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <InputField label="Plot / Field Name" required>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className={inputCls}
                placeholder="North Canal Plot"
              />
            </InputField>
            <InputField label="Village" required>
              <input
                required
                value={form.village}
                onChange={(e) => setForm({ ...form, village: e.target.value })}
                className={inputCls}
                placeholder="Sanwer"
              />
            </InputField>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <InputField label="Crop">
              <select value={form.crop} onChange={(e) => setForm({ ...form, crop: e.target.value })} className={inputCls}>
                {CROPS.map((crop) => (
                  <option key={crop} value={crop}>
                    {labelize(crop)}
                  </option>
                ))}
              </select>
            </InputField>
            <InputField label="Area (Acres)" required>
              <input
                required
                type="number"
                step="0.001"
                min="0.001"
                value={form.area_acres}
                onChange={(e) => setForm({ ...form, area_acres: e.target.value })}
                className={inputCls}
                placeholder="8.5"
              />
            </InputField>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setFormOpen(false)} className={btnSecondary}>
              Cancel
            </button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {editing ? 'Save Changes' : 'Create Field'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Field"
        message={`Delete field "${deleteTarget?.name}"? Fields referenced by bookings cannot be removed.`}
        confirmLabel="Delete"
        loading={deleting}
        onConfirm={onDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
