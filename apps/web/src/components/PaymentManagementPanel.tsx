import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Download,
  IndianRupee,
  Printer,
  RotateCcw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { apiRequest, formatDateTime, formatINR, getToken } from '../lib/api';
import type { InvoiceRecord } from '../lib/types';
import { KpiCard } from './KpiCard';
import { Modal } from './Modal';
import { StatusBadge } from './StatusBadge';

interface PaymentManagementPanelProps {
  invoices: InvoiceRecord[];
  onRefresh: () => Promise<void>;
}

interface FlatTransaction {
  invoiceId: string;
  invoiceNumber: string;
  patientName: string;
  patientMrn: string;
  referenceId: string;
  receiptNumber: string;
  method: string;
  amountMinor: number;
  refundedMinor: number;
  paidAt: string;
  status: string;
  recordedByName: string;
  verifiedAt?: string;
}

export function PaymentManagementPanel({ invoices, onRefresh }: PaymentManagementPanelProps) {
  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Record Payment form
  const unpaidInvoices = useMemo(
    () => invoices.filter((i) => i.status !== 'PAID' && i.status !== 'CANCELLED' && i.status !== 'REFUNDED' && i.totalMinor - i.paidMinor > 0),
    [invoices]
  );
  const [selectedInvId, setSelectedInvId] = useState('');
  const [payMethod, setPayMethod] = useState('UPI');
  const [payAmountRupees, setPayAmountRupees] = useState(0);
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [submittingPay, setSubmittingPay] = useState(false);

  // Refund Modal
  const [refundTx, setRefundTx] = useState<FlatTransaction | null>(null);
  const [refundRupees, setRefundRupees] = useState(0);
  const [refundReason, setRefundReason] = useState('');
  const [refunding, setRefunding] = useState(false);

  const transactions = useMemo<FlatTransaction[]>(() => {
    const list: FlatTransaction[] = [];
    for (const inv of invoices) {
      for (const p of inv.payments ?? []) {
        const pAny = p as unknown as {
          receiptNumber?: string;
          status?: string;
          refundedMinor?: number;
          verifiedAt?: string;
        };
        list.push({
          invoiceId: inv._id,
          invoiceNumber: inv.invoiceNumber,
          patientName: inv.patientId?.fullName ?? 'Unknown',
          patientMrn: inv.patientId?.mrn ?? 'N/A',
          referenceId: p.referenceId,
          receiptNumber: pAny.receiptNumber ?? `RCP-${p.referenceId}`,
          method: p.method,
          amountMinor: p.amountMinor,
          refundedMinor: pAny.refundedMinor ?? 0,
          paidAt: p.paidAt,
          status: pAny.status ?? (inv.status === 'REFUNDED' ? 'REFUNDED' : 'SUCCESS'),
          recordedByName: p.recordedByName,
          verifiedAt: pAny.verifiedAt,
        });
      }
    }
    list.sort((a, b) => new Date(b.paidAt).getTime() - new Date(a.paidAt).getTime());
    return list;
  }, [invoices]);

  const kpis = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10);
    let totalReceivedMinor = 0;
    let todayMinor = 0;
    let failedCount = 0;
    let refundTotalMinor = 0;

    for (const t of transactions) {
      if (t.status === 'SUCCESS') {
        totalReceivedMinor += t.amountMinor;
        if (t.paidAt.slice(0, 10) === todayStr) todayMinor += t.amountMinor;
      }
      if (t.status === 'FAILED') failedCount += 1;
      refundTotalMinor += t.refundedMinor;
    }

    const pendingMinor = unpaidInvoices.reduce((s, i) => s + Math.max(0, i.totalMinor - i.paidMinor), 0);
    return { totalReceivedMinor, todayMinor, pendingMinor, failedCount, refundTotalMinor };
  }, [transactions, unpaidInvoices]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (methodFilter !== 'ALL' && t.method !== methodFilter) return false;
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (q) {
        const hay = `${t.referenceId} ${t.receiptNumber} ${t.patientName} ${t.patientMrn} ${t.invoiceNumber}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, search, methodFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(totalPages, page);
  const pageItems = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  async function handleRecordPayment(e: FormEvent) {
    e.preventDefault();
    const targetId = selectedInvId || unpaidInvoices[0]?._id;
    if (!targetId) return;
    setSubmittingPay(true);
    setFeedback(null);
    try {
      await apiRequest(`/billing/invoices/${targetId}/pay`, {
        method: 'POST',
        body: JSON.stringify({
          method: payMethod,
          amountMinor: Math.round(Number(payAmountRupees) * 100),
          referenceId: payRef.trim() || undefined,
          notes: payNotes.trim() || undefined,
        }),
      });
      setFeedback({ type: 'success', message: 'Payment recorded and receipt generated.' });
      setPayRef('');
      setPayNotes('');
      await onRefresh();
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Payment failed' });
    } finally {
      setSubmittingPay(false);
    }
  }

  async function handleDownloadReceipt(tx: FlatTransaction) {
    const token = getToken();
    const res = await fetch(`/api/v1/billing/invoices/${tx.invoiceId}/payments/${encodeURIComponent(tx.referenceId)}/receipt/pdf`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${tx.referenceId}-receipt.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleVerify(tx: FlatTransaction) {
    try {
      await apiRequest(`/billing/invoices/${tx.invoiceId}/payments/${encodeURIComponent(tx.referenceId)}/verify`, {
        method: 'POST',
      });
      setFeedback({ type: 'success', message: `Transaction ${tx.referenceId} verified.` });
      await onRefresh();
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Verification failed' });
    }
  }

  async function handleRefund(e: FormEvent) {
    e.preventDefault();
    if (!refundTx) return;
    setRefunding(true);
    setFeedback(null);
    try {
      await apiRequest(`/billing/invoices/${refundTx.invoiceId}/payments/${encodeURIComponent(refundTx.referenceId)}/refund`, {
        method: 'POST',
        body: JSON.stringify({
          amountMinor: Math.round(Number(refundRupees) * 100),
          reason: refundReason.trim(),
        }),
      });
      setFeedback({ type: 'success', message: `Refund processed for ${refundTx.referenceId}.` });
      setRefundTx(null);
      setRefundReason('');
      await onRefresh();
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Refund failed' });
    } finally {
      setRefunding(false);
    }
  }

  return (
    <div className="space-y-5">
      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            <span>{feedback.message}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="underline">Dismiss</button>
        </div>
      )}

      {/* Payment KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <KpiCard title="Total Received" value={formatINR(kpis.totalReceivedMinor)} icon={IndianRupee} tone="purple" />
        <KpiCard title="Today's Collections" value={formatINR(kpis.todayMinor)} icon={CreditCard} tone="navy" />
        <KpiCard title="Pending Payments" value={formatINR(kpis.pendingMinor)} icon={AlertCircle} tone="amber" />
        <KpiCard title="Failed Transactions" value={kpis.failedCount} icon={AlertCircle} tone="rose" />
        <KpiCard title="Refund Totals" value={formatINR(kpis.refundTotalMinor)} icon={RotateCcw} tone="indigo" />
      </div>

      {/* Record Payment Form */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">Record Invoice Payment</h3>
        {unpaidInvoices.length === 0 ? (
          <p className="text-xs text-slate-400">All invoices are settled.</p>
        ) : (
          <form onSubmit={handleRecordPayment} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Invoice</label>
              <select
                value={selectedInvId || unpaidInvoices[0]?._id || ''}
                onChange={(e) => {
                  setSelectedInvId(e.target.value);
                  const inv = unpaidInvoices.find((i) => i._id === e.target.value);
                  if (inv) setPayAmountRupees(Math.round((inv.totalMinor - inv.paidMinor) / 100));
                }}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
              >
                {unpaidInvoices.map((inv) => (
                  <option key={inv._id} value={inv._id}>
                    {inv.invoiceNumber} — {inv.patientId?.fullName} (Due {formatINR(inv.totalMinor - inv.paidMinor)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Method</label>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
              >
                <option value="UPI">UPI</option>
                <option value="CASH">Cash</option>
                <option value="DEBIT_CARD">Debit Card</option>
                <option value="CREDIT_CARD">Credit Card</option>
                <option value="ONLINE_GATEWAY">Online Gateway</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Amount (INR)</label>
              <input
                type="number"
                min={1}
                required
                value={payAmountRupees}
                onChange={(e) => setPayAmountRupees(Number(e.target.value))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Reference ID (Optional)</label>
              <input
                placeholder="Auto-generated if blank"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={submittingPay}
              className="px-4 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold disabled:opacity-50"
            >
              {submittingPay ? 'Recording...' : 'Record Payment'}
            </button>
          </form>
        )}
      </div>

      {/* Transaction History */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Transaction History</h3>
            <p className="text-xs text-slate-500">Receipts, reference verification, and refund management</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Search transactions"
                placeholder="TXN, receipt, patient, MRN..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <select
              aria-label="Filter by method"
              value={methodFilter}
              onChange={(e) => {
                setMethodFilter(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="ALL">All Methods</option>
              <option value="UPI">UPI</option>
              <option value="CASH">Cash</option>
              <option value="DEBIT_CARD">Debit Card</option>
              <option value="CREDIT_CARD">Credit Card</option>
              <option value="ONLINE_GATEWAY">Online Gateway</option>
            </select>
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="ALL">All Statuses</option>
              <option value="SUCCESS">Success</option>
              <option value="PENDING">Pending</option>
              <option value="FAILED">Failed</option>
              <option value="REFUNDED">Refunded</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 uppercase">
                <th className="py-2 pr-3">Transaction / Receipt</th>
                <th className="py-2 pr-3">Patient & MRN</th>
                <th className="py-2 pr-3">Invoice #</th>
                <th className="py-2 pr-3">Method</th>
                <th className="py-2 pr-3">Amount</th>
                <th className="py-2 pr-3">Date</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pageItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">No transactions found</td>
                </tr>
              ) : (
                pageItems.map((tx) => {
                  const refundable = tx.amountMinor - tx.refundedMinor;
                  return (
                    <tr key={`${tx.invoiceId}-${tx.referenceId}`} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-3">
                        <div className="font-mono font-semibold text-purple-700">{tx.referenceId}</div>
                        <div className="text-[10px] font-mono text-slate-400">{tx.receiptNumber}</div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-slate-900">{tx.patientName}</div>
                        <div className="text-[11px] font-mono text-slate-500">{tx.patientMrn}</div>
                      </td>
                      <td className="py-2.5 pr-3 font-mono">{tx.invoiceNumber}</td>
                      <td className="py-2.5 pr-3">{tx.method.replace(/_/g, ' ')}</td>
                      <td className="py-2.5 pr-3 font-semibold">{formatINR(tx.amountMinor)}</td>
                      <td className="py-2.5 pr-3 text-slate-500">{formatDateTime(tx.paidAt)}</td>
                      <td className="py-2.5 pr-3"><StatusBadge value={tx.status} /></td>
                      <td className="py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            title="Download Receipt PDF"
                            onClick={() => handleDownloadReceipt(tx)}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-purple-700"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Print Receipt"
                            onClick={() => window.print()}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          {!tx.verifiedAt && (
                            <button
                              type="button"
                              title="Verify Reference"
                              onClick={() => handleVerify(tx)}
                              className="p-1.5 rounded-lg border border-slate-200 hover:bg-emerald-50 text-emerald-700"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {refundable > 0 && tx.status !== 'REFUNDED' && (
                            <button
                              type="button"
                              title="Initiate Refund"
                              onClick={() => {
                                setRefundTx(tx);
                                setRefundRupees(Math.round(refundable / 100));
                                setRefundReason('');
                              }}
                              className="p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-700"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between mt-4 pt-3 border-t border-slate-100 text-xs text-slate-600">
            <span>Page {safePage} of {totalPages} ({filtered.length} transactions)</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded-lg border border-slate-300 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1 rounded-lg border border-slate-300 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Refund Modal */}
      <Modal
        open={!!refundTx}
        title={`Initiate Refund — ${refundTx?.referenceId ?? ''}`}
        onClose={() => setRefundTx(null)}
      >
        <form onSubmit={handleRefund} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Refund Amount (INR)</label>
            <input
              type="number"
              min={1}
              required
              value={refundRupees}
              onChange={(e) => setRefundRupees(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Refund Reason</label>
            <textarea
              required
              minLength={3}
              rows={3}
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
              placeholder="Enter reason for refund..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={refunding || refundReason.trim().length < 3}
            className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold disabled:opacity-50"
          >
            {refunding ? 'Processing Refund...' : 'Confirm Refund'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
