'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, ArrowUpRight, RotateCcw, Hammer, Pencil, Trash2, Loader2 } from 'lucide-react';
import { apiRequest, ApiError } from '@/lib/api';
import { formatDateTime, formatINR, localInputToISO, paiseToRupees, rupeesToPaise, toLocalDateTimeInput } from '@/lib/format';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import type { Farmer, Tool, ToolRental } from '@/types';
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

export default function ToolsPage() {
  const { isManager } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState<'catalog' | 'rentals'>('catalog');
  const [tools, setTools] = useState<Tool[]>([]);
  const [rentals, setRentals] = useState<ToolRental[]>([]);
  const [farmers, setFarmers] = useState<Farmer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Tool CRUD
  const [toolOpen, setToolOpen] = useState(false);
  const [editingTool, setEditingTool] = useState<Tool | null>(null);
  const [toolForm, setToolForm] = useState({ name: '', description: '', rate_rupees: '300' });
  const [deleteTarget, setDeleteTarget] = useState<Tool | null>(null);

  // Checkout
  const [checkoutTool, setCheckoutTool] = useState<Tool | null>(null);
  const [checkoutForm, setCheckoutForm] = useState({ farmer_id: '', due_at: '', deposit_rupees: '1000', condition_out: '' });

  // Return
  const [returnTarget, setReturnTarget] = useState<{ rentalId: string; toolName: string; depositPaise: number } | null>(null);
  const [returnForm, setReturnForm] = useState({ condition_in: '', late_fee_rupees: '0', damage_fee_rupees: '0' });

  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [tl, rl, fm] = await Promise.all([
        apiRequest<Tool[]>('/api/tools'),
        apiRequest<ToolRental[]>('/api/tools/rentals'),
        apiRequest<Farmer[]>('/api/farmers?limit=500'),
      ]);
      setTools(tl);
      setRentals(rl);
      setFarmers(fm);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load small tools');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const onSaveTool = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: toolForm.name.trim(),
        description: toolForm.description.trim() || null,
        rate_paise: rupeesToPaise(toolForm.rate_rupees || 0),
      };
      if (editingTool) {
        await apiRequest(`/api/tools/${editingTool.id}`, { method: 'PATCH', body: payload });
        toast.success('Tool updated');
      } else {
        await apiRequest('/api/tools', { method: 'POST', body: payload });
        toast.success('Tool added');
      }
      setToolOpen(false);
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to save tool');
    } finally {
      setSaving(false);
    }
  };

  const openCheckout = (t: Tool) => {
    const due = new Date();
    due.setDate(due.getDate() + 2);
    due.setHours(18, 0, 0, 0);
    setCheckoutTool(t);
    setCheckoutForm({
      farmer_id: farmers[0]?.id || '',
      due_at: toLocalDateTimeInput(due),
      deposit_rupees: '1000',
      condition_out: 'Good working condition',
    });
  };

  const onCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutTool) return;
    setSaving(true);
    try {
      await apiRequest('/api/tools/checkout', {
        method: 'POST',
        body: {
          tool_id: String(checkoutTool.id),
          farmer_id: String(checkoutForm.farmer_id),
          due_at: localInputToISO(checkoutForm.due_at),
          deposit_paise: rupeesToPaise(checkoutForm.deposit_rupees || 0),
          condition_out: checkoutForm.condition_out.trim() || null,
        },
      });
      toast.success(`${checkoutTool.name} checked out!`);
      setCheckoutTool(null);
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Checkout failed');
    } finally {
      setSaving(false);
    }
  };

  const onReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnTarget) return;
    setSaving(true);
    try {
      const res = await apiRequest<ToolRental>('/api/tools/return', {
        method: 'POST',
        body: {
          rental_id: Number(returnTarget.rentalId),
          condition_in: returnForm.condition_in.trim() || null,
          late_fee_paise: rupeesToPaise(returnForm.late_fee_rupees || 0),
          damage_fee_paise: rupeesToPaise(returnForm.damage_fee_rupees || 0),
        },
      });
      toast.success(`Tool returned! Refund: ${formatINR(res.refund_paise)}`);
      setReturnTarget(null);
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Return failed');
    } finally {
      setSaving(false);
    }
  };

  const onDeleteTool = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await apiRequest(`/api/tools/${deleteTarget.id}`, { method: 'DELETE' });
      toast.success('Tool deleted');
      setDeleteTarget(null);
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Cannot delete tool');
    } finally {
      setSaving(false);
    }
  };

  const refundPreview = returnTarget
    ? Math.max(
        0,
        returnTarget.depositPaise -
          rupeesToPaise(returnForm.late_fee_rupees || 0) -
          rupeesToPaise(returnForm.damage_fee_rupees || 0)
      )
    : 0;

  const overdueCount = rentals.filter((r) => r.is_overdue).length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Small Tool Rentals"
        subtitle={`Checkout/return workflow with ₹1,000 default deposits & overdue tracking${overdueCount ? ` · ${overdueCount} overdue` : ''}`}
        actions={
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-medium">
              <button
                type="button"
                onClick={() => setTab('catalog')}
                className={`px-3 py-1.5 rounded-md cursor-pointer ${tab === 'catalog' ? 'bg-emerald-700 text-white' : 'text-slate-600'}`}
              >
                Tools ({tools.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('rentals')}
                className={`px-3 py-1.5 rounded-md cursor-pointer ${tab === 'rentals' ? 'bg-emerald-700 text-white' : 'text-slate-600'}`}
              >
                History ({rentals.length})
              </button>
            </div>
            {isManager && (
              <button
                type="button"
                onClick={() => {
                  setEditingTool(null);
                  setToolForm({ name: '', description: '', rate_rupees: '300' });
                  setToolOpen(true);
                }}
                className={btnPrimary}
              >
                <Plus className="w-4 h-4" />
                Add Tool
              </button>
            )}
          </div>
        }
      />

      {loading ? (
        <LoadingState label="Loading tools..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : tab === 'catalog' ? (
        tools.length === 0 ? (
          <Card>
            <EmptyState title="No tools registered" description="Add small agricultural tools like sprayers, cutters and meters." />
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {tools.map((t) => (
              <Card key={t.id} className={`p-5 flex flex-col justify-between gap-4 ${t.is_overdue ? 'border-rose-300' : ''}`}>
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="p-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-100">
                        <Hammer className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-semibold text-slate-900 truncate">{t.name}</h3>
                        <p className="text-xs text-slate-500">{formatINR(t.rate_paise, true)} / day</p>
                      </div>
                    </div>
                    <StatusBadge
                      status={t.available ? 'available' : t.is_overdue ? 'overdue' : 'rented'}
                      label={t.available ? 'Available' : t.is_overdue ? 'Overdue' : 'Checked Out'}
                    />
                  </div>
                  {t.description && <p className="text-xs text-slate-500 mt-3">{t.description}</p>}
                  {!t.available && t.borrower_name && (
                    <div className={`mt-3 rounded-xl p-3 text-xs border ${t.is_overdue ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-sky-50 border-sky-200 text-sky-900'}`}>
                      <p className="font-semibold">{t.borrower_name} ({t.borrower_phone})</p>
                      <p className="mt-0.5">Due: {formatDateTime(t.due_at)}</p>
                      <p className="mt-0.5">Deposit held: {formatINR(t.active_deposit_paise, true)}</p>
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  {t.available ? (
                    <button type="button" onClick={() => openCheckout(t)} className={`${btnPrimary} py-1.5 px-3 text-xs`}>
                      <ArrowUpRight className="w-3.5 h-3.5" /> Check Out
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setReturnTarget({
                          rentalId: t.active_rental_id!,
                          toolName: t.name,
                          depositPaise: Number(t.active_deposit_paise || 0),
                        });
                        setReturnForm({ condition_in: 'Good', late_fee_rupees: '0', damage_fee_rupees: '0' });
                      }}
                      className={`${btnSecondary} py-1.5 px-3 text-xs`}
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Record Return
                    </button>
                  )}
                  {isManager && (
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTool(t);
                          setToolForm({
                            name: t.name,
                            description: t.description || '',
                            rate_rupees: paiseToRupees(t.rate_paise),
                          });
                          setToolOpen(true);
                        }}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(t)}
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
        )
      ) : (
        <Card className="overflow-hidden">
          {rentals.length === 0 ? (
            <EmptyState title="No rental history yet" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50/80 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    <th className="px-5 py-3">Tool</th>
                    <th className="px-4 py-3">Farmer</th>
                    <th className="px-4 py-3">Checkout → Due</th>
                    <th className="px-4 py-3 text-right">Deposit</th>
                    <th className="px-4 py-3 text-right">Fees / Refund</th>
                    <th className="px-5 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rentals.map((r) => (
                    <tr key={r.id} className="hover:bg-emerald-50/30">
                      <td className="px-5 py-3.5 font-medium text-slate-900">{r.tool_name}</td>
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-slate-800">{r.farmer_name}</p>
                        <p className="text-xs text-slate-500">{r.farmer_village}</p>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                        <p>{formatDateTime(r.checkout_at)}</p>
                        <p className="text-slate-400">Due: {formatDateTime(r.due_at)}</p>
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums">{formatINR(r.deposit_paise, true)}</td>
                      <td className="px-4 py-3.5 text-right text-xs tabular-nums">
                        {r.returned_at ? (
                          <div>
                            <p className="text-emerald-700 font-semibold">Refund {formatINR(r.refund_paise, true)}</p>
                            {(Number(r.late_fee_paise) > 0 || Number(r.damage_fee_paise) > 0) && (
                              <p className="text-rose-600">
                                Fees {formatINR(Number(r.late_fee_paise) + Number(r.damage_fee_paise), true)}
                              </p>
                            )}
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        {r.returned_at ? (
                          <StatusBadge status="completed" label="Returned" />
                        ) : r.is_overdue ? (
                          <StatusBadge status="overdue" label={`Overdue (${r.days_overdue}d)`} />
                        ) : (
                          <StatusBadge status="rented" label="Active" />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Tool CRUD Modal */}
      <Modal open={toolOpen} onClose={() => setToolOpen(false)} title={editingTool ? 'Edit Tool' : 'Add Small Tool'}>
        <form onSubmit={onSaveTool} className="space-y-4">
          <InputField label="Tool Name" required>
            <input required value={toolForm.name} onChange={(e) => setToolForm({ ...toolForm, name: e.target.value })} className={inputCls} />
          </InputField>
          <InputField label="Daily Rental Rate (₹)" required>
            <input required type="number" min="0" step="0.01" value={toolForm.rate_rupees} onChange={(e) => setToolForm({ ...toolForm, rate_rupees: e.target.value })} className={inputCls} />
          </InputField>
          <InputField label="Description">
            <textarea rows={2} value={toolForm.description} onChange={(e) => setToolForm({ ...toolForm, description: e.target.value })} className={inputCls} />
          </InputField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setToolOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Tool
            </button>
          </div>
        </form>
      </Modal>

      {/* Checkout Modal */}
      <Modal open={Boolean(checkoutTool)} onClose={() => setCheckoutTool(null)} title={`Check Out — ${checkoutTool?.name}`}>
        <form onSubmit={onCheckout} className="space-y-4">
          <InputField label="Farmer" required>
            <select required value={checkoutForm.farmer_id} onChange={(e) => setCheckoutForm({ ...checkoutForm, farmer_id: e.target.value })} className={inputCls}>
              {farmers.map((f) => (
                <option key={f.id} value={f.id}>{f.name} ({f.village})</option>
              ))}
            </select>
          </InputField>
          <div className="grid grid-cols-2 gap-4">
            <InputField label="Due Return Date" required>
              <input required type="datetime-local" value={checkoutForm.due_at} onChange={(e) => setCheckoutForm({ ...checkoutForm, due_at: e.target.value })} className={inputCls} />
            </InputField>
            <InputField label="Security Deposit (₹)" required>
              <input required type="number" min="0" step="1" value={checkoutForm.deposit_rupees} onChange={(e) => setCheckoutForm({ ...checkoutForm, deposit_rupees: e.target.value })} className={inputCls} />
            </InputField>
          </div>
          <InputField label="Condition at Checkout">
            <input value={checkoutForm.condition_out} onChange={(e) => setCheckoutForm({ ...checkoutForm, condition_out: e.target.value })} className={inputCls} />
          </InputField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCheckoutTool(null)} className={btnSecondary}>Cancel</button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Confirm Checkout
            </button>
          </div>
        </form>
      </Modal>

      {/* Return Modal */}
      <Modal open={Boolean(returnTarget)} onClose={() => setReturnTarget(null)} title={`Return — ${returnTarget?.toolName}`}>
        <form onSubmit={onReturn} className="space-y-4">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs">
            Security Deposit Held: <strong>{formatINR(returnTarget?.depositPaise)}</strong>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <InputField label="Late Fee (₹)">
              <input type="number" min="0" step="0.01" value={returnForm.late_fee_rupees} onChange={(e) => setReturnForm({ ...returnForm, late_fee_rupees: e.target.value })} className={inputCls} />
            </InputField>
            <InputField label="Damage Fee (₹)">
              <input type="number" min="0" step="0.01" value={returnForm.damage_fee_rupees} onChange={(e) => setReturnForm({ ...returnForm, damage_fee_rupees: e.target.value })} className={inputCls} />
            </InputField>
          </div>
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm font-semibold text-emerald-900">
            Deposit Refund to Farmer: {formatINR(refundPreview)}
          </div>
          <InputField label="Condition on Return">
            <input value={returnForm.condition_in} onChange={(e) => setReturnForm({ ...returnForm, condition_in: e.target.value })} className={inputCls} />
          </InputField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setReturnTarget(null)} className={btnSecondary}>Cancel</button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Complete Return
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Tool"
        message={`Delete "${deleteTarget?.name}"? Tools with rental history cannot be deleted.`}
        loading={saving}
        onConfirm={onDeleteTool}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
