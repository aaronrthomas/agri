'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  Eye,
  Phone,
  MapPin,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from 'lucide-react';
import { apiRequest, apiRequestWithMeta, ApiError } from '@/lib/api';
import { formatINR, formatDate } from '@/lib/format';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import type { Farmer, FarmerDetail } from '@/types';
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

const PAGE_SIZE = 20;

export default function FarmersPage() {
  const { isManager } = useAuth();
  const toast = useToast();
  const [farmers, setFarmers] = useState<Farmer[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState('');
  const [village, setVillage] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Farmer | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', village: '', district: '', notes: '' });

  const [detailOpen, setDetailOpen] = useState(false);
  const [detail, setDetail] = useState<FarmerDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Farmer | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        limit: String(PAGE_SIZE),
        offset: String(page * PAGE_SIZE),
      });
      if (search.trim()) qs.set('search', search.trim());
      if (village.trim()) qs.set('village', village.trim());
      const res = await apiRequestWithMeta<Farmer[]>(`/api/farmers?${qs.toString()}`);
      setFarmers(res.data);
      setTotal(res.totalCount ?? res.data.length);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load farmers');
    } finally {
      setLoading(false);
    }
  }, [page, search, village]);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm({ name: '', phone: '', village: '', district: 'Indore', notes: '' });
    setFormOpen(true);
  };

  const openEdit = (f: Farmer) => {
    setEditing(f);
    setForm({
      name: f.name,
      phone: f.phone,
      village: f.village,
      district: f.district || '',
      notes: f.notes || '',
    });
    setFormOpen(true);
  };

  const openDetail = async (f: Farmer) => {
    setDetailOpen(true);
    setDetailLoading(true);
    setDetail(null);
    try {
      const d = await apiRequest<FarmerDetail>(`/api/farmers/${f.id}`);
      setDetail(d);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to load farmer details');
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        phone: form.phone.trim(),
        village: form.village.trim(),
        district: form.district.trim() || null,
        notes: form.notes.trim() || null,
      };
      if (editing) {
        await apiRequest(`/api/farmers/${editing.id}`, { method: 'PATCH', body: payload });
        toast.success('Farmer updated successfully');
      } else {
        await apiRequest('/api/farmers', { method: 'POST', body: payload });
        toast.success('Farmer added successfully');
      }
      setFormOpen(false);
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to save farmer');
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/farmers/${deleteTarget.id}`, { method: 'DELETE' });
      toast.success('Farmer record deleted');
      setDeleteTarget(null);
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Cannot delete farmer');
    } finally {
      setDeleting(false);
    }
  };

  const villages = Array.from(new Set(farmers.map((f) => f.village))).sort();
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Farmers"
        subtitle="Customer profiles, villages, rental history and outstanding khata balances"
        actions={
          <button type="button" onClick={openCreate} className={btnPrimary}>
            <Plus className="w-4 h-4" />
            Add Farmer
          </button>
        }
      />

      {/* Search & Filter */}
      <Card className="p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setPage(0);
              setSearch(e.target.value);
            }}
            placeholder="Search by name, phone, village or district..."
            className={`${inputCls} pl-9`}
          />
        </div>
        <select
          value={village}
          onChange={(e) => {
            setPage(0);
            setVillage(e.target.value);
          }}
          className={`${inputCls} sm:w-52`}
        >
          <option value="">All villages</option>
          {villages.map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <LoadingState label="Loading farmers..." />
        ) : error ? (
          <div className="p-6">
            <ErrorState message={error} onRetry={load} />
          </div>
        ) : farmers.length === 0 ? (
          <EmptyState
            title="No farmers found"
            description="Try adjusting your search or add a new farmer record."
            action={
              <button type="button" onClick={openCreate} className={btnPrimary}>
                <Plus className="w-4 h-4" /> Add Farmer
              </button>
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50/80 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    <th className="px-6 py-3">Farmer</th>
                    <th className="px-4 py-3">Contact</th>
                    <th className="px-4 py-3">Village / District</th>
                    <th className="px-4 py-3 text-right">Fields</th>
                    <th className="px-4 py-3 text-right">Rentals</th>
                    <th className="px-4 py-3 text-right">Outstanding</th>
                    <th className="px-6 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {farmers.map((f) => {
                    const out = Number(f.outstanding_paise ?? 0);
                    return (
                      <tr key={f.id} className="hover:bg-emerald-50/30">
                        <td className="px-6 py-3.5">
                          <button
                            type="button"
                            onClick={() => openDetail(f)}
                            className="font-semibold text-slate-900 hover:text-emerald-700 text-left cursor-pointer"
                          >
                            {f.name}
                          </button>
                          {f.notes && <p className="text-xs text-slate-400 truncate max-w-xs">{f.notes}</p>}
                        </td>
                        <td className="px-4 py-3.5 text-slate-600 tabular-nums">
                          <span className="inline-flex items-center gap-1.5">
                            <Phone className="w-3.5 h-3.5 text-slate-400" />
                            {f.phone}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-slate-600">
                          <span className="inline-flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                            {f.village}
                            {f.district ? `, ${f.district}` : ''}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right tabular-nums text-slate-700">{f.field_count ?? 0}</td>
                        <td className="px-4 py-3.5 text-right tabular-nums text-slate-700">{f.booking_count ?? 0}</td>
                        <td className="px-4 py-3.5 text-right tabular-nums font-semibold">
                          <span className={out > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                            {formatINR(out, true)}
                          </span>
                        </td>
                        <td className="px-6 py-3.5">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => openDetail(f)}
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-emerald-700"
                              title="View history"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            {isManager && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEdit(f)}
                                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                                  title="Edit"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(f)}
                                  className="p-1.5 rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                                  title="Delete"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {total > PAGE_SIZE && (
              <div className="px-6 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <span>
                  Showing {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, total)} of {total}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={page === 0}
                    onClick={() => setPage((p) => p - 1)}
                    className={`${btnSecondary} py-1 px-2`}
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="px-2">
                    Page {page + 1} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page + 1 >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className={`${btnSecondary} py-1 px-2`}
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </Card>

      {/* Add / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Farmer' : 'Add Farmer'}
        subtitle="Store farmer contact and village information"
      >
        <form onSubmit={onSave} className="space-y-4">
          <InputField label="Full Name" required>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className={inputCls}
              placeholder="e.g. Rajesh Verma"
            />
          </InputField>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <InputField label="Phone Number" required>
              <input
                required
                minLength={5}
                maxLength={20}
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className={inputCls}
                placeholder="9826011001"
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
          <InputField label="District">
            <input
              value={form.district}
              onChange={(e) => setForm({ ...form, district: e.target.value })}
              className={inputCls}
              placeholder="Indore"
            />
          </InputField>
          <InputField label="Notes">
            <textarea
              rows={3}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className={inputCls}
              placeholder="Preferred timings, credit notes, group details..."
            />
          </InputField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setFormOpen(false)} className={btnSecondary}>
              Cancel
            </button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {editing ? 'Save Changes' : 'Create Farmer'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Farmer Detail Modal */}
      <Modal
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        title={detail?.name || 'Farmer Profile'}
        subtitle={detail ? `${detail.phone} · ${detail.village}${detail.district ? `, ${detail.district}` : ''}` : undefined}
        size="xl"
      >
        {detailLoading || !detail ? (
          <LoadingState label="Loading rental history..." />
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <p className="text-xs text-slate-500">Fields</p>
                <p className="text-xl font-bold text-slate-900">{detail.summary.field_count}</p>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <p className="text-xs text-slate-500">Total Billed</p>
                <p className="text-xl font-bold text-slate-900 tabular-nums">{formatINR(detail.summary.total_billed_paise, true)}</p>
              </div>
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
                <p className="text-xs text-emerald-700">Paid</p>
                <p className="text-xl font-bold text-emerald-800 tabular-nums">{formatINR(detail.summary.total_paid_paise, true)}</p>
              </div>
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3">
                <p className="text-xs text-amber-700">Outstanding</p>
                <p className="text-xl font-bold text-amber-900 tabular-nums">{formatINR(detail.summary.outstanding_paise, true)}</p>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-2">Fields ({detail.fields.length})</h3>
              {detail.fields.length === 0 ? (
                <p className="text-xs text-slate-500">No fields linked yet.</p>
              ) : (
                <div className="grid sm:grid-cols-2 gap-2">
                  {detail.fields.map((fl) => (
                    <div key={fl.id} className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs flex justify-between">
                      <div>
                        <p className="font-semibold text-slate-900">{fl.name || 'Unnamed Field'}</p>
                        <p className="text-slate-500">{fl.village}{fl.crop ? ` · ${fl.crop}` : ''}</p>
                      </div>
                      <span className="font-semibold text-emerald-700">{Number(fl.area_acres).toFixed(2)} ac</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-2">Rental History ({detail.bookings.length})</h3>
              {detail.bookings.length === 0 ? (
                <p className="text-xs text-slate-500">No bookings recorded.</p>
              ) : (
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-left text-slate-500">
                      <tr>
                        <th className="px-3 py-2">Date</th>
                        <th className="px-3 py-2">Equipment</th>
                        <th className="px-3 py-2">Operator</th>
                        <th className="px-3 py-2">Agreed Rate</th>
                        <th className="px-3 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detail.bookings.map((b) => (
                        <tr key={b.id}>
                          <td className="px-3 py-2">{formatDate(b.start_at)}</td>
                          <td className="px-3 py-2 font-medium text-slate-900">{b.equipment_name}</td>
                          <td className="px-3 py-2 text-slate-600">{b.operator_name || '—'}</td>
                          <td className="px-3 py-2 tabular-nums">
                            {b.agreed_rate_paise ? `${formatINR(b.agreed_rate_paise, true)}/${b.agreed_billing_unit}` : 'Pending'}
                          </td>
                          <td className="px-3 py-2"><StatusBadge status={b.status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-2">Invoices ({detail.invoices.length})</h3>
              {detail.invoices.length === 0 ? (
                <p className="text-xs text-slate-500">No invoices issued yet.</p>
              ) : (
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-left text-slate-500">
                      <tr>
                        <th className="px-3 py-2">Invoice #</th>
                        <th className="px-3 py-2">Machine</th>
                        <th className="px-3 py-2 text-right">Total</th>
                        <th className="px-3 py-2 text-right">Paid</th>
                        <th className="px-3 py-2 text-right">Due</th>
                        <th className="px-3 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detail.invoices.map((inv) => (
                        <tr key={inv.id}>
                          <td className="px-3 py-2 font-medium">{inv.code}</td>
                          <td className="px-3 py-2">{inv.equipment_name}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{formatINR(inv.total_paise, true)}</td>
                          <td className="px-3 py-2 text-right tabular-nums text-emerald-700">{formatINR(inv.paid_paise, true)}</td>
                          <td className="px-3 py-2 text-right tabular-nums text-amber-700">{formatINR(inv.outstanding_paise, true)}</td>
                          <td className="px-3 py-2"><StatusBadge status={inv.payment_status || 'unpaid'} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Farmer Record"
        message={`Delete "${deleteTarget?.name}"? Records with linked fields, bookings, or tool rentals are protected and cannot be deleted.`}
        confirmLabel="Delete Farmer"
        loading={deleting}
        onConfirm={onDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
