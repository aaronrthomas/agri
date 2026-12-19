'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Search, Printer, IndianRupee, Sprout, Loader2 } from 'lucide-react';
import { apiRequest, ApiError, toPaymentMethod } from '@/lib/api';
import {
  calcInvoicePreviewPaise,
  formatDate,
  formatDateTime,
  formatINR,
  formatQty,
  labelize,
  rupeesToPaise,
} from '@/lib/format';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import type { Invoice, Job, PaymentMethod } from '@/types';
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

export default function InvoicesPage() {
  const { isManager } = useAuth();
  const toast = useToast();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [unbilledJobs, setUnbilledJobs] = useState<Job[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create invoice modal
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedJobId, setSelectedJobId] = useState('');
  const [discountRupees, setDiscountRupees] = useState('0');
  const [saving, setSaving] = useState(false);

  // Record payment modal
  const [payTarget, setPayTarget] = useState<Invoice | null>(null);
  const [payForm, setPayForm] = useState({ amount_rupees: '', method: 'upi' as PaymentMethod, reference: '' });

  // Printable invoice modal
  const [printInvoice, setPrintInvoice] = useState<Invoice | null>(null);
  const [printLoading, setPrintLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (statusFilter) qs.set('status', statusFilter);
      if (search.trim()) qs.set('search', search.trim());
      const [invs, jobs] = await Promise.all([
        apiRequest<Invoice[]>(`/api/invoices?${qs.toString()}`),
        apiRequest<Job[]>('/api/jobs'),
      ]);
      setInvoices(invs);
      setUnbilledJobs(jobs.filter((j) => j.farmer_confirmed && !j.invoice_id));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load invoices');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  const selectedJob = unbilledJobs.find((j) => j.id === selectedJobId);
  // Same quantities the backend bills: hours without downtime, acres covered, or one day
  const calcUnits = (j?: Job) => {
    if (!j) return 0;
    if (j.agreed_billing_unit === 'hour') return Math.round(Number(j.billable_hours) * 100) / 100;
    if (j.agreed_billing_unit === 'acre') return Math.round(Number(j.area_acres || 0) * 100) / 100;
    return 1;
  };
  const previewUnits = calcUnits(selectedJob);
  const previewTotal = selectedJob
    ? calcInvoicePreviewPaise(
        Number(selectedJob.agreed_rate_paise || 0),
        previewUnits,
        isManager ? rupeesToPaise(discountRupees || 0) : 0
      )
    : 0;

  const onCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedJobId) return;
    setSaving(true);
    try {
      await apiRequest('/api/invoices/from-job', {
        method: 'POST',
        body: { jobId: selectedJobId, discountAmount: isManager ? Number(discountRupees || 0) : 0 },
      });
      toast.success('Invoice generated from locked booking rate!');
      setCreateOpen(false);
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to generate invoice');
    } finally {
      setSaving(false);
    }
  };

  const openPrint = async (inv: Invoice) => {
    setPrintLoading(true);
    setPrintInvoice(inv);
    try {
      const full = await apiRequest<Invoice>(`/api/invoices/${inv.id}`);
      setPrintInvoice(full);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to load full invoice');
    } finally {
      setPrintLoading(false);
    }
  };

  const openPay = (inv: Invoice) => {
    setPayTarget(inv);
    setPayForm({
      amount_rupees: (Number(inv.outstanding_paise) / 100).toFixed(2),
      method: 'upi',
      reference: '',
    });
  };

  const onRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    const amt = rupeesToPaise(payForm.amount_rupees);
    if (amt <= 0) {
      toast.error('Payment amount must be greater than zero');
      return;
    }
    setSaving(true);
    try {
      await apiRequest('/api/payments', {
        method: 'POST',
        body: {
          farmerId: String(payTarget.farmer_id),
          invoiceId: String(payTarget.id),
          amountPaid: amt / 100,
          paymentMethod: toPaymentMethod(payForm.method),
          transactionRef: payForm.reference.trim() || null,
        },
      });
      toast.success('Payment recorded!');
      setPayTarget(null);
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Payment failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Billing & Invoices"
        subtitle="Automatically calculated from verified jobs using the agreed booking rate"
        actions={
          <button
            type="button"
            disabled={unbilledJobs.length === 0}
            onClick={() => {
              setSelectedJobId(unbilledJobs[0]?.id || '');
              setDiscountRupees('0');
              setCreateOpen(true);
            }}
            className={btnPrimary}
          >
            <Plus className="w-4 h-4" />
            Generate Invoice {unbilledJobs.length > 0 ? `(${unbilledJobs.length})` : ''}
          </button>
        }
      />

      <Card className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by invoice #, farmer, village or machine..."
            className={`${inputCls} pl-9`}
          />
        </div>
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-medium">
          {[
            { k: '', label: 'All' },
            { k: 'unpaid', label: 'Unpaid' },
            { k: 'partial', label: 'Partial' },
            { k: 'paid', label: 'Paid' },
          ].map((t) => (
            <button
              key={t.k}
              type="button"
              onClick={() => setStatusFilter(t.k)}
              className={`px-3 py-1.5 rounded-md cursor-pointer ${
                statusFilter === t.k ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <LoadingState label="Loading invoices..." />
        ) : error ? (
          <div className="p-6">
            <ErrorState message={error} onRetry={load} />
          </div>
        ) : invoices.length === 0 ? (
          <EmptyState title="No invoices found" description="Verify a completed job to issue your first invoice." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50/80 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="px-5 py-3">Invoice</th>
                  <th className="px-4 py-3">Farmer</th>
                  <th className="px-4 py-3">Equipment / Qty</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Paid</th>
                  <th className="px-4 py-3 text-right">Outstanding</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-emerald-50/30">
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <p className="font-semibold text-slate-900">{inv.code}</p>
                      <p className="text-xs text-slate-500">{formatDate(inv.created_at)}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-slate-900">{inv.farmer_name}</p>
                      <p className="text-xs text-slate-500">{inv.farmer_village}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <p className="font-medium text-slate-800">{inv.equipment_name}</p>
                      <p className="text-slate-500">
                        {formatQty(inv.quantity_thousandths, inv.agreed_billing_unit)} @ {formatINR(inv.rate_paise, true)}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums font-semibold text-slate-900">
                      {formatINR(inv.total_paise)}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-emerald-700">
                      {formatINR(inv.paid_paise)}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums font-semibold text-amber-700">
                      {formatINR(inv.outstanding_paise)}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={inv.payment_status || 'unpaid'} />
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {Number(inv.outstanding_paise) > 0 && (
                          <button
                            type="button"
                            onClick={() => openPay(inv)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 cursor-pointer"
                          >
                            <IndianRupee className="w-3.5 h-3.5" /> Pay
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openPrint(inv)}
                          className={`${btnSecondary} py-1 px-2.5 text-xs`}
                        >
                          <Printer className="w-3.5 h-3.5" /> Print
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Generate Invoice Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Generate Invoice"
        subtitle="Only farmer-confirmed completed jobs without an invoice are listed"
      >
        <form onSubmit={onCreateInvoice} className="space-y-4">
          <InputField label="Completed Verified Job" required>
            <select required value={selectedJobId} onChange={(e) => setSelectedJobId(e.target.value)} className={inputCls}>
              {unbilledJobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.code} ({j.booking_code}) — {j.farmer_name} · {j.equipment_name}
                </option>
              ))}
            </select>
          </InputField>

          {selectedJob && (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Locked Agreed Rate</span>
                <span className="font-semibold text-slate-900">
                  {formatINR(selectedJob.agreed_rate_paise)} / {selectedJob.agreed_billing_unit}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Verified Billable Quantity</span>
                <span className="font-semibold text-slate-900">
                  {previewUnits.toFixed(3).replace(/\.?0+$/, '')} {selectedJob.agreed_billing_unit}(s)
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Subtotal</span>
                <span className="font-semibold text-slate-900">
                  {formatINR(calcInvoicePreviewPaise(Number(selectedJob.agreed_rate_paise || 0), previewUnits, 0))}
                </span>
              </div>
              {isManager && rupeesToPaise(discountRupees || 0) > 0 && (
                <div className="flex justify-between text-rose-700">
                  <span>Authorized Discount</span>
                  <span>-{formatINR(rupeesToPaise(discountRupees || 0))}</span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-slate-200 text-sm font-bold text-emerald-800">
                <span>Invoice Total</span>
                <span className="tabular-nums">{formatINR(previewTotal)}</span>
              </div>
            </div>
          )}

          {isManager ? (
            <InputField label="Authorized Discount (₹)">
              <input
                type="number"
                min="0"
                step="0.01"
                value={discountRupees}
                onChange={(e) => setDiscountRupees(e.target.value)}
                className={inputCls}
              />
            </InputField>
          ) : (
            <p className="text-xs text-slate-500">Discounts can only be applied by an owner or manager.</p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className={btnSecondary}>Cancel</button>
            <button type="submit" disabled={saving || previewUnits <= 0} className={btnPrimary}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Issue Invoice
            </button>
          </div>
        </form>
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title={`Record Payment — ${payTarget?.code}`}
        subtitle={`Outstanding balance: ${formatINR(payTarget?.outstanding_paise)}`}
      >
        <form onSubmit={onRecordPayment} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <InputField label="Amount (₹)" required>
              <input
                required
                type="number"
                min="0.01"
                max={Number(payTarget?.outstanding_paise || 0) / 100}
                step="0.01"
                value={payForm.amount_rupees}
                onChange={(e) => setPayForm({ ...payForm, amount_rupees: e.target.value })}
                className={inputCls}
              />
            </InputField>
            <InputField label="Payment Method" required>
              <select
                value={payForm.method}
                onChange={(e) => setPayForm({ ...payForm, method: e.target.value as PaymentMethod })}
                className={inputCls}
              >
                <option value="upi">UPI</option>
                <option value="cash">Cash</option>
                <option value="credit_adjustment">Credit Adjustment</option>
              </select>
            </InputField>
          </div>
          <InputField label="Reference / Receipt #">
            <input
              value={payForm.reference}
              onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })}
              className={inputCls}
              placeholder="UPI txn ID or receipt number"
            />
          </InputField>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPayTarget(null)} className={btnSecondary}>Cancel</button>
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Payment
            </button>
          </div>
        </form>
      </Modal>

      {/* Printable Invoice Modal */}
      <Modal
        open={Boolean(printInvoice)}
        onClose={() => setPrintInvoice(null)}
        title={`Invoice ${printInvoice?.code}`}
        size="lg"
      >
        {printLoading || !printInvoice ? (
          <LoadingState label="Preparing invoice..." />
        ) : (
          <div className="space-y-4">
            <div className="printable-invoice bg-white rounded-xl border border-slate-200 p-6 sm:p-8 text-slate-900">
              <div className="flex items-start justify-between border-b border-slate-200 pb-5 mb-5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-700 text-white flex items-center justify-center">
                    <Sprout className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-xl font-bold text-emerald-900">Dharti Agri Rentals</h2>
                    <p className="text-xs text-slate-500">AgriTech Equipment Rental Services · Indore, MP</p>
                  </div>
                </div>
                <div className="text-right text-xs">
                  <p className="text-lg font-bold text-slate-900">{printInvoice.code}</p>
                  <p className="text-slate-500">Date: {formatDate(printInvoice.created_at)}</p>
                  <p className="text-slate-500">Reference: {printInvoice.source_code}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6 mb-6 text-xs">
                <div>
                  <p className="font-semibold text-slate-400 uppercase mb-1">Billed To</p>
                  <p className="text-sm font-bold text-slate-900">{printInvoice.farmer_name}</p>
                  <p className="text-slate-600">{printInvoice.farmer_village}{printInvoice.farmer_district ? `, ${printInvoice.farmer_district}` : ''}</p>
                  <p className="text-slate-600">Phone: {printInvoice.farmer_phone}</p>
                </div>
                <div className="text-right">
                  <p className="font-semibold text-slate-400 uppercase mb-1">Service Details</p>
                  <p className="font-semibold text-slate-900">{printInvoice.equipment_name}</p>
                  {printInvoice.operator_name && <p className="text-slate-600">Operator: {printInvoice.operator_name}</p>}
                  {printInvoice.field_name && <p className="text-slate-600">Field: {printInvoice.field_name}</p>}
                </div>
              </div>

              <table className="w-full text-sm border border-slate-200 rounded-lg overflow-hidden mb-5">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5 text-left">Description</th>
                    <th className="px-4 py-2.5 text-right">Qty</th>
                    <th className="px-4 py-2.5 text-right">Agreed Rate</th>
                    <th className="px-4 py-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-t border-slate-200">
                    <td className="px-4 py-3">
                      <p className="font-medium">{printInvoice.equipment_name}</p>
                      <p className="text-xs text-slate-500">
                        {printInvoice.agreed_billing_unit === 'hour' && printInvoice.start_meter != null
                          ? `Meter ${printInvoice.start_meter} → ${printInvoice.end_meter} (Downtime: ${Number(printInvoice.downtime_hours || 0).toFixed(2)} hr, not charged)`
                          : printInvoice.agreed_billing_unit === 'acre' && printInvoice.area_acres
                          ? `Verified Area: ${Number(printInvoice.area_acres).toFixed(2)} acres`
                          : 'Verified field rental'}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatQty(printInvoice.quantity_thousandths, printInvoice.agreed_billing_unit)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatINR(printInvoice.rate_paise)}</td>
                    <td className="px-4 py-3 text-right tabular-nums font-medium">
                      {formatINR(printInvoice.rental_paise)}
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="flex justify-end">
                <div className="w-64 space-y-1.5 text-sm">
                  {[
                    { label: 'Additional charges', paise: Number(printInvoice.additional_paise) },
                    { label: 'Discount', paise: -Number(printInvoice.discount_paise) },
                    { label: 'Tax', paise: Number(printInvoice.tax_paise) },
                    { label: 'Paid from deposit', paise: -Number(printInvoice.deposit_used_paise) },
                  ]
                    .filter((row) => row.paise !== 0)
                    .map((row) => (
                      <div key={row.label} className="flex justify-between text-slate-600 text-xs">
                        <span>{row.label}</span>
                        <span className="tabular-nums">{formatINR(row.paise)}</span>
                      </div>
                    ))}
                  <div className="flex justify-between font-bold text-base border-t border-slate-200 pt-2">
                    <span>Total</span>
                    <span className="tabular-nums">{formatINR(printInvoice.total_paise)}</span>
                  </div>
                  <div className="flex justify-between text-emerald-700 text-xs">
                    <span>Paid</span>
                    <span className="tabular-nums">{formatINR(printInvoice.paid_paise)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-amber-800 border-t border-slate-200 pt-1.5">
                    <span>Balance Due</span>
                    <span className="tabular-nums">{formatINR(printInvoice.outstanding_paise)}</span>
                  </div>
                </div>
              </div>

              {printInvoice.payments && printInvoice.payments.length > 0 && (
                <div className="mt-6 pt-4 border-t border-slate-200">
                  <p className="text-xs font-semibold uppercase text-slate-400 mb-2">Payment History</p>
                  <div className="space-y-1 text-xs">
                    {printInvoice.payments.map((p) => (
                      <div key={p.id} className="flex justify-between text-slate-600">
                        <span>
                          {formatDateTime(p.created_at)} · {labelize(p.method)}
                          {p.reference ? ` (${p.reference})` : ''}
                        </span>
                        <span className="font-medium tabular-nums text-emerald-700">{formatINR(p.amount_paise)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <p className="mt-8 text-center text-[11px] text-slate-400">
                Thank you for choosing Dharti Agri Rentals. Computer-generated verified invoice.
              </p>
            </div>

            <div className="no-print flex justify-end gap-2">
              <button type="button" onClick={() => setPrintInvoice(null)} className={btnSecondary}>
                Close
              </button>
              <button type="button" onClick={() => window.print()} className={btnPrimary}>
                <Printer className="w-4 h-4" />
                Print Invoice
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
