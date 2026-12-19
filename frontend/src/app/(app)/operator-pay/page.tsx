'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Wallet, Plus, Loader2, CheckCircle2, HardHat } from 'lucide-react';
import { apiRequest, ApiError } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import type { Operator } from '@/types';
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

interface OperatorPaymentRow {
  id: string;
  operator_name?: string;
  operatorName?: string;
  period_start?: string;
  period_end?: string;
  net_amount?: number | string;
  base_amount?: number | string;
  bonus_amount?: number | string;
  deduction_amount?: number | string;
  payment_method?: string;
  status?: string;
  payment_date?: string;
}

export default function OperatorPayPage() {
  const { user } = useAuth();
  const canPay = user?.role === 'owner' || user?.role === 'staff';
  const toast = useToast();
  const [payments, setPayments] = useState<OperatorPaymentRow[]>([]);
  const [operators, setOperators] = useState<Operator[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = `${today.slice(0, 7)}-01`;
  const [form, setForm] = useState({
    operatorId: '',
    periodStart: monthStart,
    periodEnd: today,
    bonusAmount: '0',
    deductionAmount: '0',
    paymentMethod: 'CASH',
    transactionRef: '',
    remarks: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rep, ops] = await Promise.all([
        apiRequest<{ payments?: OperatorPaymentRow[] } | OperatorPaymentRow[]>('/api/operators/payments/report'),
        apiRequest<Operator[]>('/api/operators'),
      ]);
      const rows = Array.isArray(rep) ? rep : Array.isArray(rep?.payments) ? rep.payments : [];
      setPayments(rows);
      setOperators(Array.isArray(ops) ? ops : []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load operator payments');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const totalPaid = payments.reduce((sum, p) => sum + Number(p.net_amount ?? 0), 0);

  const onPay = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/operators/payments', {
        method: 'POST',
        body: {
          operatorId: form.operatorId,
          periodStart: form.periodStart,
          periodEnd: form.periodEnd,
          bonusAmount: Number(form.bonusAmount || 0),
          deductionAmount: Number(form.deductionAmount || 0),
          paymentMethod: form.paymentMethod,
          transactionRef: form.transactionRef.trim() || null,
          markPaid: true,
          remarks: form.remarks.trim() || null,
        },
      });
      toast.success('Operator payment recorded');
      setOpen(false);
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to record operator payment');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Operator Pay"
        subtitle="Track operator salaries, hourly/daily wages, bonuses and deductions"
        actions={
          canPay && (
            <button
              type="button"
              onClick={() => {
                setForm((f) => ({ ...f, operatorId: operators[0]?.id || '' }));
                setOpen(true);
              }}
              className={btnPrimary}
            >
              <Plus className="w-4 h-4" /> Pay Operator
            </button>
          )
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Total Disbursed" value={`₹${totalPaid.toFixed(0)}`} icon={Wallet} tone="green" hint={`${payments.length} payout(s)`} />
        <StatCard label="Active Operators" value={operators.filter((o) => o.active).length} icon={HardHat} tone="blue" hint={`${operators.length} total`} />
        <StatCard label="Paid Records" value={payments.filter((p) => p.status === 'PAID').length} icon={CheckCircle2} tone="green" hint="Settled" />
      </div>

      <Card>
        {loading ? (
          <LoadingState label="Loading operator payouts..." />
        ) : error ? (
          <ErrorState message={error} onRetry={load} />
        ) : payments.length === 0 ? (
          <EmptyState title="No operator payouts yet" description="Record an operator salary or wage payout for completed work." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50/80 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="px-6 py-3">Operator</th>
                  <th className="px-4 py-3">Period</th>
                  <th className="px-4 py-3 text-right">Base</th>
                  <th className="px-4 py-3 text-right">Bonus / Ded.</th>
                  <th className="px-4 py-3 text-right">Net Paid</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-6 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-emerald-50/20">
                    <td className="px-6 py-3.5 font-medium text-slate-900">{p.operator_name ?? p.operatorName ?? '—'}</td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      {p.period_start ? String(p.period_start).slice(0, 10) : '—'} → {p.period_end ? String(p.period_end).slice(0, 10) : '—'}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums">₹{Number(p.base_amount ?? 0).toFixed(0)}</td>
                    <td className="px-4 py-3.5 text-right text-xs tabular-nums">
                      +₹{Number(p.bonus_amount ?? 0).toFixed(0)} / -₹{Number(p.deduction_amount ?? 0).toFixed(0)}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums font-semibold text-emerald-700">
                      ₹{Number(p.net_amount ?? 0).toFixed(0)}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      {p.payment_method ?? 'CASH'}
                      {p.payment_date && <span className="block text-[11px] text-slate-400">{formatDateTime(p.payment_date)}</span>}
                    </td>
                    <td className="px-6 py-3.5">
                      <StatusBadge status={p.status === 'PAID' ? 'paid' : 'warning'} label={p.status ?? 'PAID'} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="Record Operator Payment">
        <form onSubmit={onPay} className="space-y-4">
          <InputField label="Operator" required>
            <select required value={form.operatorId} onChange={(e) => setForm({ ...form, operatorId: e.target.value })} className={inputCls}>
              {operators.map((op) => (
                <option key={op.id} value={op.id}>{op.name}</option>
              ))}
            </select>
          </InputField>
          <div className="grid grid-cols-2 gap-4">
            <InputField label="Period Start" required>
              <input required type="date" value={form.periodStart} onChange={(e) => setForm({ ...form, periodStart: e.target.value })} className={inputCls} />
            </InputField>
            <InputField label="Period End" required>
              <input required type="date" value={form.periodEnd} onChange={(e) => setForm({ ...form, periodEnd: e.target.value })} className={inputCls} />
            </InputField>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <InputField label="Bonus (₹)">
              <input type="number" min="0" value={form.bonusAmount} onChange={(e) => setForm({ ...form, bonusAmount: e.target.value })} className={inputCls} />
            </InputField>
            <InputField label="Deduction (₹)">
              <input type="number" min="0" value={form.deductionAmount} onChange={(e) => setForm({ ...form, deductionAmount: e.target.value })} className={inputCls} />
            </InputField>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <InputField label="Method">
              <select value={form.paymentMethod} onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })} className={inputCls}>
                <option value="CASH">Cash</option>
                <option value="UPI">UPI</option>
                <option value="BANK_TRANSFER">Bank Transfer</option>
              </select>
            </InputField>
            <InputField label="Reference #">
              <input value={form.transactionRef} onChange={(e) => setForm({ ...form, transactionRef: e.target.value })} className={inputCls} />
            </InputField>
          </div>
          <InputField label="Remarks">
            <textarea rows={2} value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} className={inputCls} />
          </InputField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Payout
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
