import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  Mail,
  Printer,
  Search,
} from 'lucide-react';
import { apiRequest, formatDate, formatDateTime, formatINR, getToken } from '../lib/api';
import type { InvoiceRecord } from '../lib/types';
import { Modal } from './Modal';
import { StatusBadge } from './StatusBadge';

interface InvoiceManagementPanelProps {
  invoices: InvoiceRecord[];
  onRefresh: () => Promise<void>;
  onCollectPayment: (invoice: InvoiceRecord) => void;
}

interface AuditEntry {
  _id: string;
  actorName: string;
  actorRole: string;
  action: string;
  summary: string;
  createdAt: string;
}

export function InvoiceManagementPanel({ invoices, onRefresh, onCollectPayment }: InvoiceManagementPanelProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState<'date' | 'amount' | 'number'>('date');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [detailData, setDetailData] = useState<{ invoice: InvoiceRecord; auditHistory: AuditEntry[] } | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [emailTo, setEmailTo] = useState('');
  const [emailFeedback, setEmailFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [emailSending, setEmailSending] = useState(false);

  const now = new Date();
  const sevenDaysFromNow = new Date(now.getTime() + 7 * 86400_000);

  const reminders = useMemo(() => {
    const overdue: InvoiceRecord[] = [];
    const upcoming: InvoiceRecord[] = [];
    for (const inv of invoices) {
      const balance = Math.max(0, inv.totalMinor - inv.paidMinor);
      if (balance <= 0 || inv.status === 'PAID' || inv.status === 'CANCELLED' || inv.status === 'REFUNDED') continue;
      const due = new Date(inv.dueDate);
      if (due < now) overdue.push(inv);
      else if (due <= sevenDaysFromNow) upcoming.push(inv);
    }
    return { overdue, upcoming };
  }, [invoices]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = invoices.filter((inv) => {
      const balance = Math.max(0, inv.totalMinor - inv.paidMinor);
      const isOverdue =
        balance > 0 &&
        inv.status !== 'PAID' &&
        inv.status !== 'CANCELLED' &&
        inv.status !== 'REFUNDED' &&
        new Date(inv.dueDate) < now;
      const effectiveStatus = isOverdue ? 'OVERDUE' : inv.status;

      if (statusFilter !== 'ALL' && effectiveStatus !== statusFilter) return false;

      if (dateFrom) {
        const created = new Date(inv.createdAt);
        if (created < new Date(dateFrom)) return false;
      }
      if (dateTo) {
        const created = new Date(inv.createdAt);
        const end = new Date(dateTo);
        end.setHours(23, 59, 59, 999);
        if (created > end) return false;
      }

      if (q) {
        const hay = `${inv.invoiceNumber} ${inv.patientId?.fullName ?? ''} ${inv.patientId?.mrn ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'date') {
        cmp = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      } else if (sortBy === 'amount') {
        cmp = a.totalMinor - b.totalMinor;
      } else {
        cmp = a.invoiceNumber.localeCompare(b.invoiceNumber);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return list;
  }, [invoices, search, statusFilter, dateFrom, dateTo, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(totalPages, page);
  const pageItems = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  async function openDetails(inv: InvoiceRecord) {
    setDetailLoading(true);
    setEmailFeedback(null);
    setEmailTo('');
    try {
      const data = await apiRequest<{ invoice: InvoiceRecord; auditHistory: AuditEntry[] }>(`/billing/invoices/${inv._id}`);
      setDetailData(data);
    } catch {
      setDetailData({ invoice: inv, auditHistory: [] });
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleDownloadPdf(inv: InvoiceRecord) {
    const token = getToken();
    const res = await fetch(`/api/v1/billing/invoices/${inv._id}/pdf`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${inv.invoiceNumber}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleFinalize(inv: InvoiceRecord) {
    await apiRequest(`/billing/invoices/${inv._id}/finalize`, { method: 'POST' });
    await onRefresh();
    if (detailData?.invoice._id === inv._id) {
      await openDetails(inv);
    }
  }

  async function handleEmailInvoice(e: FormEvent) {
    e.preventDefault();
    if (!detailData) return;
    setEmailSending(true);
    setEmailFeedback(null);
    try {
      await apiRequest(`/billing/invoices/${detailData.invoice._id}/email`, {
        method: 'POST',
        body: JSON.stringify({ to: emailTo.trim() }),
      });
      setEmailFeedback({ type: 'success', message: `Invoice sent to ${emailTo.trim()}.` });
    } catch (err) {
      setEmailFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to send invoice email',
      });
    } finally {
      setEmailSending(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Due Dates & Reminders */}
      {(reminders.overdue.length > 0 || reminders.upcoming.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {reminders.overdue.length > 0 && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="text-xs text-rose-900">
                <p className="font-semibold">{reminders.overdue.length} Overdue Invoice(s)</p>
                <p className="text-rose-700 mt-0.5">
                  Latest: {reminders.overdue[0].invoiceNumber} ({reminders.overdue[0].patientId?.fullName}) — Due{' '}
                  {formatDate(reminders.overdue[0].dueDate)}
                </p>
              </div>
            </div>
          )}
          {reminders.upcoming.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-900">
                <p className="font-semibold">{reminders.upcoming.length} Invoice(s) Due Within 7 Days</p>
                <p className="text-amber-700 mt-0.5">
                  Next due: {reminders.upcoming[0].invoiceNumber} ({reminders.upcoming[0].patientId?.fullName}) — Due{' '}
                  {formatDate(reminders.upcoming[0].dueDate)}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Filters & Listing */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Invoice Management</h3>
            <p className="text-xs text-slate-500">Search, filter, sort, download PDF, print, and email hospital invoices</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Search invoices"
                placeholder="Invoice #, patient, MRN..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
            </div>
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
              <option value="DRAFT">Draft</option>
              <option value="UNPAID">Finalized / Unpaid</option>
              <option value="PARTIAL">Partially Paid</option>
              <option value="PAID">Paid</option>
              <option value="OVERDUE">Overdue</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
            <input
              type="date"
              aria-label="From date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              className="px-2 py-1.5 rounded-lg border border-slate-300 text-xs"
            />
            <input
              type="date"
              aria-label="To date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              className="px-2 py-1.5 rounded-lg border border-slate-300 text-xs"
            />
            <select
              aria-label="Sort invoices"
              value={`${sortBy}:${sortDir}`}
              onChange={(e) => {
                const [by, dir] = e.target.value.split(':') as ['date' | 'amount' | 'number', 'asc' | 'desc'];
                setSortBy(by);
                setSortDir(dir);
              }}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="date:desc">Date (Newest)</option>
              <option value="date:asc">Date (Oldest)</option>
              <option value="amount:desc">Amount (High-Low)</option>
              <option value="amount:asc">Amount (Low-High)</option>
              <option value="number:asc">Invoice # (A-Z)</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 uppercase">
                <th className="py-2 pr-3">Invoice #</th>
                <th className="py-2 pr-3">Patient & MRN</th>
                <th className="py-2 pr-3">Invoice Date</th>
                <th className="py-2 pr-3">Due Date</th>
                <th className="py-2 pr-3">Total</th>
                <th className="py-2 pr-3">Paid</th>
                <th className="py-2 pr-3">Outstanding</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pageItems.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-400">No invoices match your filters</td>
                </tr>
              ) : (
                pageItems.map((inv) => {
                  const balance = Math.max(0, inv.totalMinor - inv.paidMinor);
                  const isOverdue =
                    balance > 0 &&
                    inv.status !== 'PAID' &&
                    inv.status !== 'CANCELLED' &&
                    inv.status !== 'REFUNDED' &&
                    new Date(inv.dueDate) < now;
                  return (
                    <tr key={inv._id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-3 font-mono font-semibold text-purple-700">{inv.invoiceNumber}</td>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-slate-900">{inv.patientId?.fullName}</div>
                        <div className="text-[11px] font-mono text-slate-500">{inv.patientId?.mrn}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-slate-500">{formatDate(inv.createdAt)}</td>
                      <td className="py-2.5 pr-3 text-slate-500">{formatDate(inv.dueDate)}</td>
                      <td className="py-2.5 pr-3 font-semibold">{formatINR(inv.totalMinor)}</td>
                      <td className="py-2.5 pr-3 text-teal-700 font-semibold">{formatINR(inv.paidMinor)}</td>
                      <td className="py-2.5 pr-3 text-rose-700 font-semibold">{formatINR(balance)}</td>
                      <td className="py-2.5 pr-3"><StatusBadge value={isOverdue ? 'OVERDUE' : inv.status} /></td>
                      <td className="py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            title="View Details"
                            onClick={() => openDetails(inv)}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Download PDF"
                            onClick={() => handleDownloadPdf(inv)}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-purple-700"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          {balance > 0 && inv.status !== 'CANCELLED' && inv.status !== 'REFUNDED' && (
                            <button
                              type="button"
                              onClick={() => onCollectPayment(inv)}
                              className="px-2 py-1 rounded-lg bg-[#0F2942] text-white text-[11px] font-semibold"
                            >
                              Pay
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
            <span>Page {safePage} of {totalPages} ({filtered.length} invoices)</span>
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

      {/* Invoice Detail, PDF, Print & Email Modal */}
      <Modal
        open={!!detailData || detailLoading}
        title={detailData ? `Invoice ${detailData.invoice.invoiceNumber}` : 'Loading Invoice...'}
        onClose={() => setDetailData(null)}
      >
        {detailLoading ? (
          <p className="text-xs text-slate-400 py-6 text-center">Loading invoice details...</p>
        ) : (
          detailData && (
            <div className="space-y-4 text-xs max-h-[75vh] overflow-y-auto pr-1">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                <div>
                  <p className="font-bold text-slate-900">MedCore Hospital Management System</p>
                  <p className="text-slate-500">
                    {detailData.invoice.patientId?.fullName} ({detailData.invoice.patientId?.mrn})
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleDownloadPdf(detailData.invoice)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-purple-600 text-white font-semibold"
                  >
                    <Download className="w-3.5 h-3.5" /> PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-700 font-semibold"
                  >
                    <Printer className="w-3.5 h-3.5" /> Print
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                {detailData.invoice.items.map((it, i) => (
                  <div key={i} className="flex justify-between">
                    <span>{it.description} ({it.category} × {it.qty})</span>
                    <span className="font-semibold">{formatINR(it.totalMinor)}</span>
                  </div>
                ))}
              </div>

              <div className="border-t border-slate-200 pt-2 space-y-1">
                <div className="flex justify-between"><span>Subtotal</span><span>{formatINR(detailData.invoice.subtotalMinor)}</span></div>
                <div className="flex justify-between"><span>Discount</span><span>-{formatINR(detailData.invoice.discountMinor)}</span></div>
                <div className="flex justify-between"><span>Tax</span><span>{formatINR(detailData.invoice.taxMinor)}</span></div>
                <div className="flex justify-between font-bold text-slate-900"><span>Total</span><span>{formatINR(detailData.invoice.totalMinor)}</span></div>
                <div className="flex justify-between text-teal-700 font-semibold"><span>Paid</span><span>{formatINR(detailData.invoice.paidMinor)}</span></div>
                <div className="flex justify-between text-rose-700 font-semibold">
                  <span>Balance</span>
                  <span>{formatINR(Math.max(0, detailData.invoice.totalMinor - detailData.invoice.paidMinor))}</span>
                </div>
              </div>

              {/* Email Invoice */}
              <form onSubmit={handleEmailInvoice} className="border-t border-slate-200 pt-3 space-y-2">
                <label className="block font-semibold text-slate-800">Email Invoice</label>
                <div className="flex gap-2">
                  <input
                    type="email"
                    required
                    placeholder="patient@example.com"
                    value={emailTo}
                    onChange={(e) => setEmailTo(e.target.value)}
                    className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={emailSending}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0F2942] text-white font-semibold disabled:opacity-50"
                  >
                    <Mail className="w-3.5 h-3.5" /> {emailSending ? 'Sending...' : 'Send'}
                  </button>
                </div>
                {emailFeedback && (
                  <p className={emailFeedback.type === 'success' ? 'text-emerald-700' : 'text-rose-600'}>
                    {emailFeedback.message}
                  </p>
                )}
              </form>

              {/* Audit History */}
              {detailData.auditHistory.length > 0 && (
                <div className="border-t border-slate-200 pt-3 space-y-1.5">
                  <p className="font-semibold text-slate-800">Audit History</p>
                  {detailData.auditHistory.map((a) => (
                    <div key={a._id} className="text-[11px] text-slate-600 flex justify-between gap-2">
                      <span>{a.summary} ({a.actorName})</span>
                      <span className="shrink-0 text-slate-400">{formatDateTime(a.createdAt)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        )}
      </Modal>
    </div>
  );
}
