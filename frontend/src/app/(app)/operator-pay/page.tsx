'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Banknote, Clock, Loader2, Wallet } from 'lucide-react';
import { apiRequest, ApiError } from '@/lib/api';
import { formatDate, formatINR, labelize, paiseToRupees, rupeesToPaise, toLocalDateTimeInput } from '@/lib/format';
import { WAGE_UNITS } from '@/lib/wages';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import type { Operator, OperatorPayment } from '@/types';
import {
  PageHeader,
  Card,
  StatCard,
  Modal,
  LoadingState,
  ErrorState,
  EmptyState,
  InputField,
  inputCls,
  btnPrimary,
  btnSecondary,
} from '@/components/ui';

const thisMonth = () => toLocalDateTimeInput(new Date()).slice(0, 7);

/** First and last moment of a month written as 2026-12 */
function monthRange(month: string): { start: Date; end: Date } {
  const [year, number] = month.split('-').map(Number);
  return { start: new Date(year, number - 1, 1), end: new Date(year, number, 0, 23, 59, 59, 999) };
}

/** Salaried operators are owed this month's salary until it is paid; others are owed their logged work */
function amountDue(op: Operator): number {
  if (op.wage_type !== 'MONTHLY_SALARY') return Number(op.unpaid_wage_paise);
  const paid = op.paid_until && new Date(op.paid_until) >= monthRange(thisMonth()).start;
  return paid || !op.active ? 0 : Number(op.wage_rate_paise);
}

export default function OperatorPayPage() {
  const { user } = useAuth();
  const canPay = user?.role === 'owner' || user?.role === 'staff';
  const toast = useToast();
  const [operators, setOperators] = useState<Operator[]>([]);
  const [payments, setPayments] = useState<OperatorPayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [payTarget, setPayTarget] = useState<Operator | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ month: '', bonus: '', deduction: '', method: 'CASH', reference: '' });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ops, paid] = await Promise.all([
        apiRequest<Operator[]>('/api/operators'),
        apiRequest<OperatorPayment[]>('/api/operators/payments'),
      ]);
      setOperators(ops);
      setPayments(paid);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load operator pay');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openPay = (op: Operator) => {
    setForm({ month: thisMonth(), bonus: '', deduction: '', method: 'CASH', reference: '' });
    setPayTarget(op);
  };

  const salaried = payTarget?.wage_type === 'MONTHLY_SALARY';
  const basePaise = payTarget ? Number(salaried ? payTarget.wage_rate_paise : payTarget.unpaid_wage_paise) : 0;
  const netPaise = basePaise + rupeesToPaise(form.bonus) - rupeesToPaise(form.deduction);

  const onPay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    const month = monthRange(form.month);
    setSaving(true);
    try {
      await apiRequest('/api/operators/payments', {
        method: 'POST',
        body: {
          operatorId: payTarget.id,
          periodStart: salaried ? month.start.toISOString() : payTarget.unpaid_from,
          periodEnd: salaried ? month.end.toISOString() : payTarget.unpaid_to,
          bonusAmount: Number(form.bonus),
          deductionAmount: Number(form.deduction),
          paymentMethod: form.method,
          transactionRef: form.reference.trim() || null,
        },
      });
      toast.success(`Payment recorded for ${payTarget.name}`);
      setPayTarget(null);
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to record payment');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState label="Loading operator pay..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const monthStart = monthRange(thisMonth()).start;
  const paidThisMonth = payments.filter((p) => p.paid_at && new Date(p.paid_at) >= monthStart);
  const shown = operators.filter((op) => op.active || amountDue(op) > 0);

  return (
    <div className="space-y-5">
      <PageHeader title="Operator Pay" subtitle="Hours worked, wages due and payments made to machine operators" />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Due Now"
          value={formatINR(operators.reduce((sum, op) => sum + amountDue(op), 0), true)}
          icon={Wallet}
          tone="amber"
          hint={`${operators.filter((op) => amountDue(op) > 0).length} operator(s) to pay`}
        />
        <StatCard
          label="Unpaid Hours"
          value={operators.reduce((sum, op) => sum + Number(op.unpaid_hours), 0).toFixed(1)}
          icon={Clock}
          tone="blue"
          hint="Logged from completed jobs"
        />
        <StatCard
          label="Paid This Month"
          value={formatINR(paidThisMonth.reduce((sum, p) => sum + Number(p.net_paise), 0), true)}
          icon={Banknote}
          tone="green"
          hint={`${paidThisMonth.length} payment(s)`}
        />
      </div>

      <Card className="overflow-hidden">
        <h2 className="px-6 py-4 border-b border-slate-100 font-semibold text-slate-900">Wages Due</h2>
        {shown.length === 0 ? (
          <EmptyState title="No operators" description="Add operators and their pay rate on the Operators page." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50/80 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="px-6 py-3">Operator</th>
                  <th className="px-4 py-3">Pay Rate</th>
                  <th className="px-4 py-3">Unpaid Work</th>
                  <th className="px-4 py-3 text-right">Hours</th>
                  <th className="px-4 py-3 text-right">Due</th>
                  {canPay && <th className="px-6 py-3" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shown.map((op) => {
                  const due = amountDue(op);
                  const hasRate = Number(op.wage_rate_paise) > 0;
                  return (
                    <tr key={op.id} className="hover:bg-emerald-50/30">
                      <td className="px-6 py-3.5">
                        <p className="font-medium text-slate-900">{op.name}</p>
                        <p className="text-xs text-slate-500">{op.phone}</p>
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">
                        {hasRate
                          ? `${formatINR(op.wage_rate_paise, true)} per ${WAGE_UNITS[op.wage_type]}`
                          : 'Not set. Edit it on the Operators page'}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">
                        {op.unpaid_from ? `${formatDate(op.unpaid_from)} – ${formatDate(op.unpaid_to)}` : '—'}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-slate-700">{Number(op.unpaid_hours).toFixed(1)}</td>
                      <td className="px-4 py-3.5 text-right tabular-nums font-semibold text-slate-900">
                        {due > 0 ? formatINR(due, true) : <span className="font-normal text-slate-500">Nothing due</span>}
                      </td>
                      {canPay && (
                        <td className="px-6 py-3.5 text-right">
                          {/* A salaried operator can still be paid for an earlier month */}
                          {(due > 0 || (op.wage_type === 'MONTHLY_SALARY' && hasRate)) && (
                            <button
                              type="button"
                              onClick={() => openPay(op)}
                              aria-label={`Pay ${op.name}`}
                              className={`${btnSecondary} py-1.5 px-3 text-xs`}
                            >
                              Pay
                            </button>
                          )}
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

      <Card className="overflow-hidden">
        <h2 className="px-6 py-4 border-b border-slate-100 font-semibold text-slate-900">Payment History</h2>
        {payments.length === 0 ? (
          <EmptyState title="No payments yet" description="Payments you make to operators are listed here." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50/80 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="px-6 py-3">Paid On</th>
                  <th className="px-4 py-3">Operator</th>
                  <th className="px-4 py-3">For</th>
                  <th className="px-4 py-3 text-right">Hours</th>
                  <th className="px-4 py-3 text-right">Wages</th>
                  <th className="px-4 py-3 text-right">Bonus</th>
                  <th className="px-4 py-3 text-right">Deduction</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-6 py-3 text-right">Paid</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-emerald-50/30">
                    <td className="px-6 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                      {p.paid_at ? formatDate(p.paid_at) : labelize(p.status)}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-slate-900">{p.operator_name}</p>
                      <p className="text-xs text-slate-500">{p.code}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      {formatDate(p.period_start)} – {formatDate(p.period_end)}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-slate-700">{Number(p.hours).toFixed(1)}</td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-slate-700">{formatINR(p.base_paise, true)}</td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-slate-700">{formatINR(p.bonus_paise, true)}</td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-slate-700">{formatINR(p.deduction_paise, true)}</td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      {p.method === 'upi' ? 'UPI' : labelize(p.method)}
                      {p.reference && <p className="text-slate-500">{p.reference}</p>}
                    </td>
                    <td className="px-6 py-3.5 text-right tabular-nums font-semibold text-emerald-700">{formatINR(p.net_paise, true)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title={`Pay ${payTarget?.name ?? ''}`}
        subtitle={
          salaried
            ? 'Monthly salary. Each month can be paid once.'
            : `${Number(payTarget?.unpaid_hours ?? 0).toFixed(1)} hours, ${formatDate(payTarget?.unpaid_from)} – ${formatDate(payTarget?.unpaid_to)}`
        }
      >
        <form onSubmit={onPay} className="space-y-4">
          {salaried && (
            <InputField label="Salary Month" required>
              <input
                required
                type="month"
                max={thisMonth()}
                value={form.month}
                onChange={(e) => setForm({ ...form, month: e.target.value })}
                className={inputCls}
              />
            </InputField>
          )}
          <div className="grid grid-cols-2 gap-3">
            <InputField label="Bonus (₹)">
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.bonus}
                onChange={(e) => setForm({ ...form, bonus: e.target.value })}
                className={inputCls}
                placeholder="0"
              />
            </InputField>
            <InputField label="Deduction (₹)">
              <input
                type="number"
                min="0"
                max={paiseToRupees(basePaise)}
                step="0.01"
                value={form.deduction}
                onChange={(e) => setForm({ ...form, deduction: e.target.value })}
                className={inputCls}
                placeholder="0"
              />
            </InputField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <InputField label="Payment Method" required>
              <select value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })} className={inputCls}>
                <option value="CASH">Cash</option>
                <option value="UPI">UPI</option>
                <option value="BANK_TRANSFER">Bank Transfer</option>
              </select>
            </InputField>
            <InputField label="Reference">
              <input
                maxLength={120}
                value={form.reference}
                onChange={(e) => setForm({ ...form, reference: e.target.value })}
                className={inputCls}
                placeholder="UPI or bank reference"
              />
            </InputField>
          </div>
          <div className="rounded-xl bg-slate-50 p-4 text-sm space-y-1.5">
            <div className="flex justify-between text-slate-600">
              <span>{salaried ? 'Salary' : 'Wages'}</span>
              <span className="tabular-nums">{formatINR(basePaise)}</span>
            </div>
            <div className="flex justify-between font-semibold text-slate-900">
              <span>Amount to pay</span>
              <span className="tabular-nums">{formatINR(netPaise)}</span>
            </div>
          </div>
          <p className="text-xs text-slate-500">This records the payment. Hand over or transfer the money yourself.</p>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPayTarget(null)} className={btnSecondary}>
              Cancel
            </button>
            <button type="submit" disabled={saving || netPaise <= 0} className={btnPrimary}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Record Payment
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
