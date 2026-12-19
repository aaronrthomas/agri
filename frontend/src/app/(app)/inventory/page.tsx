'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Search, Pencil, Trash2, AlertTriangle, MinusCircle, Loader2 } from 'lucide-react';
import { apiRequest, ApiError } from '@/lib/api';
import { formatDateTime, formatINR, paiseToRupees, rupeesToPaise } from '@/lib/format';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import type { Equipment, SparePart, SparePartUsage } from '@/types';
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

export default function InventoryPage() {
  const { isManager } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState<'stock' | 'usage'>('stock');
  const [parts, setParts] = useState<SparePart[]>([]);
  const [usage, setUsage] = useState<SparePartUsage[]>([]);
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [search, setSearch] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [partOpen, setPartOpen] = useState(false);
  const [editing, setEditing] = useState<SparePart | null>(null);
  const [form, setForm] = useState({ name: '', category: '', quantity: '0', reorder_level: '5', unit: 'pcs', unit_cost_rupees: '0' });

  const [useTarget, setUseTarget] = useState<SparePart | null>(null);
  const [useForm, setUseForm] = useState({ quantity_used: '1', equipment_id: '', notes: '' });
  const [deleteTarget, setDeleteTarget] = useState<SparePart | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (lowStockOnly) qs.set('low_stock', 'true');
      const [sp, us, eq] = await Promise.all([
        apiRequest<SparePart[]>(`/api/spare-parts?${qs.toString()}`),
        apiRequest<SparePartUsage[]>('/api/spare-parts/usage'),
        apiRequest<Equipment[]>('/api/equipment'),
      ]);
      setParts(sp);
      setUsage(us);
      setEquipment(eq);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load spare parts');
    } finally {
      setLoading(false);
    }
  }, [search, lowStockOnly]);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  const onSavePart = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        category: form.category.trim() || null,
        quantity: Number(form.quantity),
        reorder_level: Number(form.reorder_level),
        unit: form.unit.trim() || 'pcs',
        unit_cost_paise: rupeesToPaise(form.unit_cost_rupees || 0),
      };
      if (editing) {
        await apiRequest(`/api/spare-parts/${editing.id}`, { method: 'PATCH', body: payload });
        toast.success('Spare part updated');
      } else {
        await apiRequest('/api/spare-parts', { method: 'POST', body: payload });
        toast.success('Spare part added');
      }
      setPartOpen(false);
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to save spare part');
    } finally {
      setSaving(false);
    }
  };

  const onRecordUsage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!useTarget) return;
    setSaving(true);
    try {
      const res = await apiRequest<{ remaining_quantity: number }>(`/api/spare-parts/${useTarget.id}/usage`, {
        method: 'POST',
        body: {
          quantity_used: Number(useForm.quantity_used),
          equipment_id: useForm.equipment_id ? Number(useForm.equipment_id) : null,
          notes: useForm.notes.trim() || null,
        },
      });
      toast.success(`Usage recorded! Remaining stock: ${res.remaining_quantity}`);
      setUseTarget(null);
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to record usage');
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await apiRequest(`/api/spare-parts/${deleteTarget.id}`, { method: 'DELETE' });
      toast.success('Spare part deleted');
      setDeleteTarget(null);
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Cannot delete spare part');
    } finally {
      setSaving(false);
    }
  };

  const lowStockCount = parts.filter((p) => p.is_low_stock ?? p.quantity <= p.reorder_level).length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Spare Parts Inventory"
        subtitle="Track stock counts, reorder levels, low-stock alerts and maintenance usage logs"
        actions={
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-medium">
              <button
                type="button"
                onClick={() => setTab('stock')}
                className={`px-3 py-1.5 rounded-md cursor-pointer ${tab === 'stock' ? 'bg-emerald-700 text-white' : 'text-slate-600'}`}
              >
                Stock ({parts.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('usage')}
                className={`px-3 py-1.5 rounded-md cursor-pointer ${tab === 'usage' ? 'bg-emerald-700 text-white' : 'text-slate-600'}`}
              >
                Usage Logs ({usage.length})
              </button>
            </div>
            {isManager && (
              <button
                type="button"
                onClick={() => {
                  setEditing(null);
                  setForm({ name: '', category: '', quantity: '0', reorder_level: '5', unit: 'pcs', unit_cost_rupees: '0' });
                  setPartOpen(true);
                }}
                className={btnPrimary}
              >
                <Plus className="w-4 h-4" />
                Add Part
              </button>
            )}
          </div>
        }
      />

      {lowStockCount > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3.5 flex items-center gap-2.5 text-sm text-amber-900">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
          <span>
            <strong>{lowStockCount} spare part{lowStockCount === 1 ? '' : 's'}</strong> are at or below reorder level.
          </span>
        </div>
      )}

      {tab === 'stock' && (
        <Card className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search spare parts or categories..."
              className={`${inputCls} pl-9`}
            />
          </div>
          <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer whitespace-nowrap">
            <input
              type="checkbox"
              checked={lowStockOnly}
              onChange={(e) => setLowStockOnly(e.target.checked)}
              className="rounded border-slate-300 text-amber-600"
            />
            Low stock only
          </label>
        </Card>
      )}

      {loading ? (
        <LoadingState label="Loading inventory..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : tab === 'stock' ? (
        <Card className="overflow-hidden">
          {parts.length === 0 ? (
            <EmptyState title="No spare parts found" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50/80 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    <th className="px-6 py-3">Part Name</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3 text-right">Stock</th>
                    <th className="px-4 py-3 text-right">Reorder Level</th>
                    <th className="px-4 py-3 text-right">Unit Cost</th>
                    <th className="px-4 py-3">Status</th>
                    {isManager && <th className="px-6 py-3 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {parts.map((p) => {
                    const low = p.is_low_stock ?? p.quantity <= p.reorder_level;
                    return (
                      <tr key={p.id} className={`hover:bg-emerald-50/30 ${low ? 'bg-amber-50/30' : ''}`}>
                        <td className="px-6 py-3.5 font-medium text-slate-900">{p.name}</td>
                        <td className="px-4 py-3.5 text-slate-600">{p.category || '—'}</td>
                        <td className="px-4 py-3.5 text-right tabular-nums font-bold text-slate-900">
                          {p.quantity} <span className="text-xs font-normal text-slate-500">{p.unit || 'pcs'}</span>
                        </td>
                        <td className="px-4 py-3.5 text-right tabular-nums text-slate-600">{p.reorder_level}</td>
                        <td className="px-4 py-3.5 text-right tabular-nums text-slate-700">{formatINR(p.unit_cost_paise || 0, true)}</td>
                        <td className="px-4 py-3.5">
                          <StatusBadge status={low ? 'low_stock' : 'available'} label={low ? 'Low Stock' : 'In Stock'} />
                        </td>
                        {isManager && (
                          <td className="px-6 py-3.5">
                            <div className="flex justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setUseTarget(p);
                                  setUseForm({ quantity_used: '1', equipment_id: '', notes: '' });
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 cursor-pointer"
                              >
                                <MinusCircle className="w-3.5 h-3.5" /> Use
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditing(p);
                                  setForm({
                                    name: p.name,
                                    category: p.category || '',
                                    quantity: String(p.quantity),
                                    reorder_level: String(p.reorder_level),
                                    unit: p.unit || 'pcs',
                                    unit_cost_rupees: paiseToRupees(p.unit_cost_paise || 0),
                                  });
                                  setPartOpen(true);
                                }}
                                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(p)}
                                className="p-1.5 rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : (
        <Card className="overflow-hidden">
          {usage.length === 0 ? (
            <EmptyState title="No usage records yet" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50/80 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    <th className="px-6 py-3">Date</th>
                    <th className="px-4 py-3">Part</th>
                    <th className="px-4 py-3">Equipment</th>
                    <th className="px-4 py-3 text-right">Qty Used</th>
                    <th className="px-6 py-3">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {usage.map((u) => (
                    <tr key={u.id}>
                      <td className="px-6 py-3 text-xs text-slate-600 whitespace-nowrap">{formatDateTime(u.used_at)}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{u.part_name}</td>
                      <td className="px-4 py-3 text-slate-700">{u.equipment_name || '—'}</td>
                      <td className="px-4 py-3 text-right tabular-nums font-semibold text-rose-700">
                        -{u.quantity_used} {u.unit}
                      </td>
                      <td className="px-6 py-3 text-xs text-slate-500">{u.notes || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      <Modal open={partOpen} onClose={() => setPartOpen(false)} title={editing ? 'Edit Spare Part' : 'Add Spare Part'}>
        <form onSubmit={onSavePart} className="space-y-4">
          <InputField label="Part Name" required>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} />
          </InputField>
          <div className="grid grid-cols-2 gap-4">
            <InputField label="Category">
              <input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={inputCls} placeholder="Filters, Blades, Belts..." />
            </InputField>
            <InputField label="Unit">
              <input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} className={inputCls} placeholder="pcs, set, can" />
            </InputField>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <InputField label="Quantity" required>
              <input required type="number" min="0" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} className={inputCls} />
            </InputField>
            <InputField label="Reorder At" required>
              <input required type="number" min="0" value={form.reorder_level} onChange={(e) => setForm({ ...form, reorder_level: e.target.value })} className={inputCls} />
            </InputField>
            <InputField label="Unit Cost (₹)">
              <input type="number" min="0" step="0.01" value={form.unit_cost_rupees} onChange={(e) => setForm({ ...form, unit_cost_rupees: e.target.value })} className={inputCls} />
            </InputField>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPartOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Part
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(useTarget)} onClose={() => setUseTarget(null)} title={`Record Usage — ${useTarget?.name}`} subtitle={`Available stock: ${useTarget?.quantity} ${useTarget?.unit || 'pcs'}`}>
        <form onSubmit={onRecordUsage} className="space-y-4">
          <InputField label="Quantity Used" required>
            <input
              required
              type="number"
              min="1"
              max={useTarget?.quantity}
              value={useForm.quantity_used}
              onChange={(e) => setUseForm({ ...useForm, quantity_used: e.target.value })}
              className={inputCls}
            />
          </InputField>
          <InputField label="Equipment (optional)">
            <select value={useForm.equipment_id} onChange={(e) => setUseForm({ ...useForm, equipment_id: e.target.value })} className={inputCls}>
              <option value="">General maintenance</option>
              {equipment.map((eq) => (
                <option key={eq.id} value={eq.id}>{eq.name}</option>
              ))}
            </select>
          </InputField>
          <InputField label="Notes">
            <input value={useForm.notes} onChange={(e) => setUseForm({ ...useForm, notes: e.target.value })} className={inputCls} placeholder="Replaced during service" />
          </InputField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setUseTarget(null)} className={btnSecondary}>Cancel</button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Deduct Stock
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Spare Part"
        message={`Delete "${deleteTarget?.name}"? Parts with recorded usage history cannot be deleted.`}
        loading={saving}
        onConfirm={onDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
