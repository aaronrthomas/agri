'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, IndianRupee, Wallet, CheckCircle2, Loader2 } from 'lucide-react';
import { apiRequest, ApiError } from '@/lib/api';
import { formatDateTime, formatINR, labelize, rupeesToPaise } from '@/lib/format';
import { useToast } from '@/context/ToastContext';
import type { Invoice, Payment, PaymentMethod } from '@/types';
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

export default function PaymentsPage() {
  const toast = useToast();
  const [payments, setPayments] = useState<Payment[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [methodFilter, setMethodFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ invoice_id: '', amount_rupees: '', method: 'upi' as PaymentMethod, reference: '' });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = methodFilter ? `?method=${methodFilter}` : '';
      const [pm, inv] = await Promise.all([
        apiRequest<Payment[]>(`/api/payments${qs}`),
        apiRequest<Invoice[]>('/api/invoices'),
      ]);
      setPayments(pm);
      setInvoices(inv);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load payments');
    } finally {
      setLoading(false);
    }
  }, [methodFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const unpaidInvoices = invoices.filter((i) => Number(i.outstanding_paise) > 0);
  const totalCollected = payments.reduce((sum, p) => sum + BigInt(p.amount_paise), 0n);
  const totalOutstanding = unpaidInvoices.reduce((sum, i) => sum + BigInt(i.outstanding_paise), 0n);
  const selectedInv = unpaidInvoices.find((i) => i.id === form.invoice_id);

  const onSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = rupeesToPaise(form.amount_rupees);
    if (amt <= 0) {
      toast.error('Amount must be greater than zero');
      return;
    }
    setSaving(true);
    try {
      await apiRequest('/api/payments', {
        method: 'POST',
        body: {
          farmerId: selectedInv?.farmer_id || undefined,
          invoiceId: String(form.invoice_id),
          amountPaid: amt / 100,
          paymentMethod: form.method === 'credit_adjustment' ? 'ADJUSTMENT' : form.method.toUpperCase(),
          transactionRef: form.reference.trim() || null,
        },
      });
      toast.success('Payment recorded!');
      setOpen(false);
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Payment rejected');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Payments & Credit Ledger"
        subtitle="Track cash, UPI and credit adjustment collections against farmer invoices"
        actions={
          <button
            type="button"
            disabled={unpaidInvoices.length === 0}
            onClick={() => {
              const first = unpaidInvoices[0];
              setForm({
                invoice_id: first?.id || '',
                amount_rupees: first ? (Number(first.outstanding_paise) / 100).toFixed(2) : '',
                method: 'upi',
                reference: '',
              });
              setOpen(true);
            }}
            className={btnPrimary}
          >
            <Plus className="w-4 h-4" />
            Record Payment
          </button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Payments Shown" value={formatINR(totalCollected.toString(), true)} icon={CheckCircle2} tone="green" hint={`${payments.length} transaction(s)`} />
        <StatCard label="Outstanding Khata" value={formatINR(totalOutstanding.toString(), true)} icon={Wallet} tone={totalOutstanding > 0n ? 'amber' : 'green'} hint={`${unpaidInvoices.length} open invoice(s)`} />
        <StatCard label="Settled Invoices" value={invoices.length - unpaidInvoices.length} icon={IndianRupee} tone="slate" hint={`of ${invoices.length} total`} />
      </div>

      <Card className="p-4 flex items-center gap-3">
        <select value={methodFilter} onChange={(e) => setMethodFilter(e.target.value)} className={`${inputCls} sm:w-56`}>
          <option value="">All payment methods</option>
          <option value="cash">Cash</option>
          <option value="upi">UPI</option>
          <option value="credit_adjustment">Credit Adjustment</option>
        </select>
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <LoadingState label="Loading payment history..." />
        ) : error ? (
          <div className="p-6">
            <ErrorState message={error} onRetry={load} />
          </div>
        ) : payments.length === 0 ? (
          <EmptyState title="No payments recorded" description="Record full or partial payments from the Invoices or Payments page." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50/80 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="px-6 py-3">Date</th>
                  <th className="px-4 py-3">Farmer</th>
                  <th className="px-4 py-3">Invoice / Machine</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-6 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-emerald-50/30">
                    <td className="px-6 py-3.5 text-xs text-slate-600 whitespace-nowrap">{formatDateTime(p.created_at)}</td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-slate-900">{p.farmer_name}</p>
                      <p className="text-xs text-slate-500">{p.farmer_village}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <p className="font-medium text-slate-800">Invoice #{p.invoice_id}</p>
                      <p className="text-slate-500">{p.equipment_name}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={p.method === 'upi' ? 'active' : 'service'} label={labelize(p.method)} />
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">{p.reference || '—'}</td>
                    <td className="px-6 py-3.5 text-right tabular-nums font-semibold text-emerald-700">
                      {formatINR(p.amount_paise)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="Record Payment" subtitle="Over-payments exceeding the invoice balance are blocked automatically">
        <form onSubmit={onSave} className="space-y-4">
          <InputField label="Invoice" required>
            <select
              required
              value={form.invoice_id}
              onChange={(e) => {
                const inv = unpaidInvoices.find((x) => x.id === e.target.value);
                setForm({
                  ...form,
                  invoice_id: e.target.value,
                  amount_rupees: inv ? (Number(inv.outstanding_paise) / 100).toFixed(2) : '',
                });
              }}
              className={inputCls}
            >
              {unpaidInvoices.map((inv) => (
                <option key={inv.id} value={inv.id}>
                  Inv #{inv.id} — {inv.farmer_name} (Due: {formatINR(inv.outstanding_paise)})
                </option>
              ))}
            </select>
          </InputField>
          {selectedInv && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900">
              Invoice Total: <strong>{formatINR(selectedInv.total_paise)}</strong> · Paid: <strong>{formatINR(selectedInv.paid_paise)}</strong> · Max Allowed: <strong>{formatINR(selectedInv.outstanding_paise)}</strong>
            </div>
          )}
          <div className="grid grid-cols-2 gap-4">
            <InputField label="Amount (₹)" required>
              <input
                required
                type="number"
                min="0.01"
                max={selectedInv ? Number(selectedInv.outstanding_paise) / 100 : undefined}
                step="0.01"
                value={form.amount_rupees}
                onChange={(e) => setForm({ ...form, amount_rupees: e.target.value })}
                className={inputCls}
              />
            </InputField>
            <InputField label="Method" required>
              <select value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value as PaymentMethod })} className={inputCls}>
                <option value="upi">UPI</option>
                <option value="cash">Cash</option>
                <option value="credit_adjustment">Credit Adjustment</option>
              </select>
            </InputField>
          </div>
          <InputField label="Reference">
            <input value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} className={inputCls} placeholder="UPI transaction ID / receipt #" />
          </InputField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Payment
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
