'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Plus,
  IndianRupee,
  Wallet,
  CheckCircle2,
  Loader2,
  Bell,
  PhoneMissed,
  Phone,
  MessageCircle,
  Check,
} from 'lucide-react';
import { apiRequest, ApiError, toPaymentMethod } from '@/lib/api';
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

interface OverdueInvoiceRow {
  id: string;
  invoice_number: string;
  full_name: string;
  mobile_number: string;
  village_name: string;
  due_date: string;
  outstanding_balance: string | number;
}

interface OverdueReport {
  count: number;
  totalOverdue: number;
  overdueInvoices: OverdueInvoiceRow[];
}

interface MissedCallRow {
  id: string;
  phone: string;
  callerName: string;
  notes: string;
  status: string;
  farmerId: string | null;
  farmerName: string | null;
  farmerCode: string | null;
  villageName: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

export default function PaymentsPage() {
  const toast = useToast();
  const [payments, setPayments] = useState<Payment[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [overdue, setOverdue] = useState<OverdueReport>({ count: 0, totalOverdue: 0, overdueInvoices: [] });
  const [missedCalls, setMissedCalls] = useState<MissedCallRow[]>([]);
  const [methodFilter, setMethodFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sendingReminders, setSendingReminders] = useState(false);
  const [form, setForm] = useState({ invoice_id: '', amount_rupees: '', method: 'upi' as PaymentMethod, reference: '' });

  const [callModalOpen, setCallModalOpen] = useState(false);
  const [callSaving, setCallSaving] = useState(false);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [callForm, setCallForm] = useState({ phone: '', callerName: '', notes: '' });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = methodFilter ? `?method=${methodFilter}` : '';
      const [pm, inv, ov, mc] = await Promise.all([
        apiRequest<Payment[]>(`/api/payments${qs}`),
        apiRequest<Invoice[]>('/api/invoices'),
        apiRequest<OverdueReport>('/api/payments/overdue').catch(() => ({ count: 0, totalOverdue: 0, overdueInvoices: [] })),
        apiRequest<MissedCallRow[]>('/api/notifications/missed-calls').catch(() => []),
      ]);
      setPayments(pm);
      setInvoices(inv);
      setOverdue(ov && Array.isArray(ov.overdueInvoices) ? ov : { count: 0, totalOverdue: 0, overdueInvoices: [] });
      setMissedCalls(Array.isArray(mc) ? mc : []);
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
          farmerId: selectedInv?.farmer_id,
          invoiceId: form.invoice_id,
          amountPaid: amt / 100,
          paymentMethod: toPaymentMethod(form.method),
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

  const onSendReminders = async () => {
    setSendingReminders(true);
    try {
      const res = await apiRequest<{ remindersSent: number }>('/api/payments/reminders/send', { method: 'POST' });
      toast.success(`Sent ${res?.remindersSent ?? 0} overdue payment reminder(s).`);
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to send reminders');
    } finally {
      setSendingReminders(false);
    }
  };

  const onLogMissedCall = async (e: React.FormEvent) => {
    e.preventDefault();
    setCallSaving(true);
    try {
      await apiRequest('/api/notifications/missed-calls', {
        method: 'POST',
        body: {
          phone: callForm.phone.trim(),
          callerName: callForm.callerName.trim() || null,
          notes: callForm.notes.trim() || null,
        },
      });
      toast.success('Missed call logged');
      setCallForm({ phone: '', callerName: '', notes: '' });
      setCallModalOpen(false);
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to log missed call');
    } finally {
      setCallSaving(false);
    }
  };

  const onResolveMissedCall = async (id: string) => {
    setResolvingId(id);
    try {
      await apiRequest(`/api/notifications/missed-calls/${id}/resolve`, { method: 'PATCH' });
      toast.success('Marked as called back');
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to update missed call');
    } finally {
      setResolvingId(null);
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
                  <th className="px-4 py-3">Invoice / Payment</th>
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
                      <p className="font-medium text-slate-800">{p.invoice_code || 'No invoice'}</p>
                      <p className="text-slate-500">{p.code}</p>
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

      {/* Overdue Payment Reminders */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Bell className="w-4 h-4 text-amber-600" />
              Payment Reminders
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {overdue.count} overdue invoice{overdue.count === 1 ? '' : 's'} totaling{' '}
              <strong>₹{Number(overdue.totalOverdue || 0).toFixed(2)}</strong>
            </p>
          </div>
          <button
            type="button"
            disabled={sendingReminders || overdue.count === 0}
            onClick={onSendReminders}
            className={btnPrimary}
          >
            {sendingReminders ? <Loader2 className="w-4 h-4 animate-spin" /> : <Bell className="w-4 h-4" />}
            Send Reminders ({overdue.count})
          </button>
        </div>
        {overdue.overdueInvoices.length === 0 ? (
          <EmptyState title="No overdue invoices" description="All issued invoices are either paid or not yet past their due date." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50/80 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="px-6 py-3">Farmer</th>
                  <th className="px-4 py-3">Invoice</th>
                  <th className="px-4 py-3">Due Date</th>
                  <th className="px-4 py-3 text-right">Due Amount</th>
                  <th className="px-6 py-3 text-right">Quick Remind</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overdue.overdueInvoices.map((inv) => {
                  const cleanPhone = String(inv.mobile_number || '').replace(/\D/g, '').slice(-10);
                  const dueAmt = Number(inv.outstanding_balance || 0).toFixed(2);
                  const waText = encodeURIComponent(
                    `Namaste ${inv.full_name}, your invoice ${inv.invoice_number} has an overdue balance of Rs.${dueAmt}. Please clear it at your earliest convenience.`,
                  );
                  return (
                    <tr key={inv.id} className="hover:bg-amber-50/30">
                      <td className="px-6 py-3">
                        <p className="font-medium text-slate-900">{inv.full_name}</p>
                        <p className="text-xs text-slate-500">{inv.village_name} · {inv.mobile_number}</p>
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-slate-700">{inv.invoice_number}</td>
                      <td className="px-4 py-3 text-xs text-rose-700">{inv.due_date ? formatDateTime(inv.due_date) : '—'}</td>
                      <td className="px-4 py-3 text-right tabular-nums font-semibold text-rose-700">₹{dueAmt}</td>
                      <td className="px-6 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {cleanPhone && (
                            <>
                              <a
                                href={`tel:+91${cleanPhone}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                <Phone className="w-3.5 h-3.5" /> Call
                              </a>
                              <a
                                href={`https://wa.me/91${cleanPhone}?text=${waText}`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
                              >
                                <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                              </a>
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
        )}
      </Card>

      {/* Missed-Call Log */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <PhoneMissed className="w-4 h-4 text-rose-600" />
              Missed-Call Log
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {missedCalls.filter((c) => c.status !== 'READ').length} pending callback(s)
            </p>
          </div>
          <button type="button" onClick={() => setCallModalOpen(true)} className={btnSecondary}>
            <Plus className="w-4 h-4" /> Log Missed Call
          </button>
        </div>
        {missedCalls.length === 0 ? (
          <EmptyState title="No missed calls logged" description="Log incoming missed calls from farmers so the team can call them back promptly." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50/80 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="px-6 py-3">Caller</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">Notes</th>
                  <th className="px-4 py-3">Logged At</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {missedCalls.map((mc) => {
                  const isResolved = mc.status === 'READ';
                  const cleanPhone = String(mc.phone || '').replace(/\D/g, '').slice(-10);
                  return (
                    <tr key={mc.id} className={isResolved ? 'opacity-65' : 'hover:bg-rose-50/20'}>
                      <td className="px-6 py-3">
                        <p className="font-medium text-slate-900">{mc.farmerName || mc.callerName}</p>
                        {mc.villageName && <p className="text-xs text-slate-500">{mc.villageName}</p>}
                      </td>
                      <td className="px-4 py-3 text-xs tabular-nums text-slate-700">{mc.phone}</td>
                      <td className="px-4 py-3 text-xs text-slate-600 max-w-xs truncate">{mc.notes}</td>
                      <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{formatDateTime(mc.createdAt)}</td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          status={isResolved ? 'paid' : 'unpaid'}
                          label={isResolved ? 'Called Back' : 'Pending'}
                        />
                      </td>
                      <td className="px-6 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {cleanPhone && (
                            <a
                              href={`tel:+91${cleanPhone}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <Phone className="w-3.5 h-3.5" /> Call
                            </a>
                          )}
                          {!isResolved && (
                            <button
                              type="button"
                              disabled={resolvingId === mc.id}
                              onClick={() => onResolveMissedCall(mc.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-xs font-medium text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                            >
                              {resolvingId === mc.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                              Mark Called Back
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={callModalOpen} onClose={() => setCallModalOpen(false)} title="Log Missed Call" subtitle="Phone numbers matching a registered farmer are linked automatically">
        <form onSubmit={onLogMissedCall} className="space-y-4">
          <InputField label="Phone Number" required>
            <input
              required
              type="tel"
              minLength={7}
              value={callForm.phone}
              onChange={(e) => setCallForm({ ...callForm, phone: e.target.value })}
              className={inputCls}
              placeholder="e.g. 9826012345"
            />
          </InputField>
          <InputField label="Caller Name (optional)">
            <input
              value={callForm.callerName}
              onChange={(e) => setCallForm({ ...callForm, callerName: e.target.value })}
              className={inputCls}
              placeholder="Leave blank to auto-match farmer"
            />
          </InputField>
          <InputField label="Notes (optional)">
            <textarea
              rows={2}
              value={callForm.notes}
              onChange={(e) => setCallForm({ ...callForm, notes: e.target.value })}
              className={inputCls}
              placeholder="e.g. Asked about tractor availability for tomorrow"
            />
          </InputField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCallModalOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" disabled={callSaving} className={btnPrimary}>
              {callSaving && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Missed Call
            </button>
          </div>
        </form>
      </Modal>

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
                  {inv.code} — {inv.farmer_name} (Due: {formatINR(inv.outstanding_paise)})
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
