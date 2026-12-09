import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Edit3,
  Eye,
  FilePlus2,
  Phone,
  Plus,
  Search,
  Trash2,
  User,
} from 'lucide-react';
import { apiRequest, formatDate, formatDateTime, formatINR } from '../lib/api';
import type { InvoiceRecord, PatientRecord } from '../lib/types';
import { Modal } from './Modal';
import { StatusBadge } from './StatusBadge';

type ServiceCategory = 'CONSULTATION' | 'LAB' | 'PHARMACY' | 'BED' | 'PROCEDURE' | 'EMERGENCY';

interface LineItemDraft {
  category: ServiceCategory;
  description: string;
  qty: number;
  unitPriceRupees: number;
}

interface PatientBillingPanelProps {
  onInvoiceMutated: () => Promise<void> | void;
  onCollectPayment: (invoice: InvoiceRecord) => void;
}

const CATEGORIES: Array<{ value: ServiceCategory; label: string }> = [
  { value: 'CONSULTATION', label: 'Consultation' },
  { value: 'LAB', label: 'Laboratory' },
  { value: 'PHARMACY', label: 'Pharmacy' },
  { value: 'BED', label: 'Bed / Room' },
  { value: 'PROCEDURE', label: 'Surgery / Procedure' },
  { value: 'EMERGENCY', label: 'Emergency' },
];

export function PatientBillingPanel({ onInvoiceMutated, onCollectPayment }: PatientBillingPanelProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selectedPatient, setSelectedPatient] = useState<PatientRecord | null>(null);

  const [historyInvoices, setHistoryInvoices] = useState<InvoiceRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [historyStatus, setHistoryStatus] = useState('ALL');
  const [historySortBy, setHistorySortBy] = useState<'createdAt' | 'totalMinor' | 'dueDate'>('createdAt');
  const [historySortDir, setHistorySortDir] = useState<'desc' | 'asc'>('desc');

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Create / Edit Modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState<InvoiceRecord | null>(null);
  const [departmentName, setDepartmentName] = useState('General');
  const [items, setItems] = useState<LineItemDraft[]>([
    { category: 'CONSULTATION', description: 'OPD Specialist Consultation', qty: 1, unitPriceRupees: 800 },
  ]);
  const [discountType, setDiscountType] = useState<'FIXED' | 'PERCENT'>('FIXED');
  const [discountValue, setDiscountValue] = useState(0);
  const [taxPct, setTaxPct] = useState(5);
  const [dueDate, setDueDate] = useState(() => new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Detail & Cancel Modals
  const [detailInvoice, setDetailInvoice] = useState<InvoiceRecord | null>(null);
  const [cancelInvoice, setCancelInvoice] = useState<InvoiceRecord | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  async function runPatientSearch(q: string) {
    setSearching(true);
    setSearchError(null);
    try {
      const params = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
      const list = await apiRequest<PatientRecord[]>(`/patients${params}`);
      setPatients(list);
      if (!selectedPatient && list.length > 0) {
        setSelectedPatient(list[0]);
      }
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Failed to search patients');
    } finally {
      setSearching(false);
    }
  }

  async function loadPatientHistory(patientId: string) {
    setHistoryLoading(true);
    try {
      const params = new URLSearchParams({
        patientId,
        status: historyStatus,
        sortBy: historySortBy,
        sortDir: historySortDir,
      });
      if (historySearch.trim()) params.set('q', historySearch.trim());
      const list = await apiRequest<InvoiceRecord[]>(`/billing/invoices?${params.toString()}`);
      setHistoryInvoices(list);
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Failed to load billing history' });
    } finally {
      setHistoryLoading(false);
    }
  }

  useEffect(() => {
    runPatientSearch('');
  }, []);

  useEffect(() => {
    if (selectedPatient) {
      loadPatientHistory(selectedPatient._id);
    } else {
      setHistoryInvoices([]);
    }
  }, [selectedPatient?._id, historyStatus, historySortBy, historySortDir]);

  const previewTotals = useMemo(() => {
    const subtotalMinor = items.reduce((s, i) => s + Math.max(1, i.qty) * Math.round(Math.max(0, i.unitPriceRupees) * 100), 0);
    const rawDiscount =
      discountType === 'PERCENT'
        ? Math.round((subtotalMinor * Math.min(100, Math.max(0, discountValue))) / 100)
        : Math.round(Math.max(0, discountValue) * 100);
    const discountMinor = Math.min(subtotalMinor, rawDiscount);
    const taxableMinor = Math.max(0, subtotalMinor - discountMinor);
    const taxMinor = Math.round((taxableMinor * Math.min(30, Math.max(0, taxPct))) / 100);
    return {
      subtotalMinor,
      discountMinor,
      taxMinor,
      totalMinor: taxableMinor + taxMinor,
    };
  }, [items, discountType, discountValue, taxPct]);

  const patientSummary = useMemo(() => {
    const active = historyInvoices.filter((i) => i.status !== 'CANCELLED' && i.status !== 'REFUNDED');
    const billedMinor = active.reduce((s, i) => s + i.totalMinor, 0);
    const paidMinor = active.reduce((s, i) => s + i.paidMinor, 0);
    const outstandingMinor = active.reduce((s, i) => s + Math.max(0, i.totalMinor - i.paidMinor), 0);
    return { billedMinor, paidMinor, outstandingMinor };
  }, [historyInvoices]);

  function openCreateModal() {
    setEditingInvoice(null);
    setDepartmentName('General');
    setItems([{ category: 'CONSULTATION', description: 'OPD Specialist Consultation', qty: 1, unitPriceRupees: 800 }]);
    setDiscountType('FIXED');
    setDiscountValue(0);
    setTaxPct(5);
    setDueDate(new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10));
    setNotes('');
    setEditorOpen(true);
  }

  function openEditModal(inv: InvoiceRecord) {
    setEditingInvoice(inv);
    setDepartmentName(inv.departmentName);
    setItems(
      inv.items.map((i) => ({
        category: i.category as ServiceCategory,
        description: i.description,
        qty: i.qty,
        unitPriceRupees: Math.round(i.unitPriceMinor / 100),
      }))
    );
    setDiscountType('FIXED');
    setDiscountValue(Math.round(inv.discountMinor / 100));
    const taxable = Math.max(1, inv.subtotalMinor - inv.discountMinor);
    setTaxPct(Math.round((inv.taxMinor / taxable) * 100));
    setDueDate(new Date(inv.dueDate).toISOString().slice(0, 10));
    setNotes(inv.notes ?? '');
    setEditorOpen(true);
  }

  async function handleSaveInvoice(e: FormEvent) {
    e.preventDefault();
    if (!selectedPatient) return;
    setSaving(true);
    setFeedback(null);
    try {
      const payload = {
        patientId: selectedPatient._id,
        departmentName,
        items: items.map((i) => ({
          category: i.category,
          description: i.description,
          qty: Number(i.qty),
          unitPriceMinor: Math.round(Number(i.unitPriceRupees) * 100),
        })),
        discountType,
        discountValue: discountType === 'PERCENT' ? Number(discountValue) : Math.round(Number(discountValue) * 100),
        taxPct: Number(taxPct),
        dueDate,
        notes: notes.trim() || undefined,
      };

      if (editingInvoice) {
        await apiRequest(`/billing/invoices/${editingInvoice._id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setFeedback({ type: 'success', message: `Invoice ${editingInvoice.invoiceNumber} updated successfully.` });
      } else {
        await apiRequest('/billing/invoices', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setFeedback({ type: 'success', message: `New invoice created for ${selectedPatient.fullName}.` });
      }

      setEditorOpen(false);
      await loadPatientHistory(selectedPatient._id);
      await onInvoiceMutated();
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Failed to save invoice' });
    } finally {
      setSaving(false);
    }
  }

  async function handleCancelInvoice(e: FormEvent) {
    e.preventDefault();
    if (!cancelInvoice || !selectedPatient) return;
    setCancelling(true);
    setFeedback(null);
    try {
      await apiRequest(`/billing/invoices/${cancelInvoice._id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: cancelReason.trim() }),
      });
      setFeedback({ type: 'success', message: `Invoice ${cancelInvoice.invoiceNumber} cancelled.` });
      setCancelInvoice(null);
      setCancelReason('');
      await loadPatientHistory(selectedPatient._id);
      await onInvoiceMutated();
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Failed to cancel invoice' });
    } finally {
      setCancelling(false);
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
          <button type="button" onClick={() => setFeedback(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Patient Search */}
        <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Patient Search</h3>
            <p className="text-xs text-slate-500">Search by MRN, patient name, or phone number</p>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runPatientSearch(searchQuery);
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Search patients by MRN, name, or phone"
                placeholder="MRN, name, or phone..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold"
            >
              Find
            </button>
          </form>

          {searchError && <p className="text-xs text-rose-600">{searchError}</p>}

          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 border border-slate-100 rounded-lg">
            {searching ? (
              <p className="p-4 text-xs text-slate-400 text-center">Searching patients...</p>
            ) : patients.length === 0 ? (
              <p className="p-4 text-xs text-slate-400 text-center">No matching patients found</p>
            ) : (
              patients.map((pt) => {
                const active = selectedPatient?._id === pt._id;
                return (
                  <button
                    key={pt._id}
                    type="button"
                    onClick={() => setSelectedPatient(pt)}
                    className={`w-full text-left p-3 transition-colors ${
                      active ? 'bg-purple-50 border-l-4 border-l-purple-600' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900">{pt.fullName}</span>
                      <span className="font-mono text-[11px] text-purple-700 font-semibold">{pt.mrn}</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1">
                      <span>{pt.phone}</span>
                      <StatusBadge value={pt.careStatus} />
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Selected Patient Details & Billing History */}
        <div className="lg:col-span-8 space-y-5">
          {!selectedPatient ? (
            <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-400">
              Select a patient from the search panel to view details and manage invoices.
            </div>
          ) : (
            <>
              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="p-2.5 rounded-xl bg-purple-100 text-purple-700">
                      <User className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-slate-900">{selectedPatient.fullName}</h3>
                        <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                          {selectedPatient.mrn}
                        </span>
                        <StatusBadge value={selectedPatient.careStatus} />
                      </div>
                      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 mt-1">
                        <span className="inline-flex items-center gap-1">
                          <Phone className="w-3.5 h-3.5" /> {selectedPatient.phone}
                        </span>
                        {selectedPatient.insurance?.provider && (
                          <span>
                            Insurance: <strong>{selectedPatient.insurance.provider}</strong> ({selectedPatient.insurance.policyNumber})
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={openCreateModal}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold shrink-0"
                  >
                    <FilePlus2 className="w-4 h-4" /> Create Patient Invoice
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-3 mt-4 pt-4 border-t border-slate-100">
                  <div>
                    <p className="text-[11px] uppercase text-slate-500 font-medium">Total Billed</p>
                    <p className="text-sm font-bold text-slate-900">{formatINR(patientSummary.billedMinor)}</p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase text-slate-500 font-medium">Total Paid</p>
                    <p className="text-sm font-bold text-teal-700">{formatINR(patientSummary.paidMinor)}</p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase text-slate-500 font-medium">Outstanding</p>
                    <p className="text-sm font-bold text-rose-700">{formatINR(patientSummary.outstandingMinor)}</p>
                  </div>
                </div>
              </div>

              {/* Billing History */}
              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
                  <h4 className="text-sm font-semibold text-slate-900">Patient Billing History</h4>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="search"
                      aria-label="Filter patient invoices"
                      placeholder="Search invoice # or dept..."
                      value={historySearch}
                      onChange={(e) => setHistorySearch(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && selectedPatient) loadPatientHistory(selectedPatient._id);
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                    />
                    <select
                      aria-label="Filter by invoice status"
                      value={historyStatus}
                      onChange={(e) => setHistoryStatus(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                    >
                      <option value="ALL">All Statuses</option>
                      <option value="UNPAID">Unpaid</option>
                      <option value="PARTIAL">Partial</option>
                      <option value="PAID">Paid</option>
                      <option value="CANCELLED">Cancelled</option>
                    </select>
                    <select
                      aria-label="Sort invoices"
                      value={`${historySortBy}:${historySortDir}`}
                      onChange={(e) => {
                        const [by, dir] = e.target.value.split(':') as ['createdAt' | 'totalMinor' | 'dueDate', 'asc' | 'desc'];
                        setHistorySortBy(by);
                        setHistorySortDir(dir);
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                    >
                      <option value="createdAt:desc">Newest First</option>
                      <option value="createdAt:asc">Oldest First</option>
                      <option value="totalMinor:desc">Highest Amount</option>
                      <option value="dueDate:asc">Due Date (Earliest)</option>
                    </select>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 uppercase">
                        <th className="py-2 pr-3">Invoice #</th>
                        <th className="py-2 pr-3">Date</th>
                        <th className="py-2 pr-3">Services</th>
                        <th className="py-2 pr-3">Total</th>
                        <th className="py-2 pr-3">Paid</th>
                        <th className="py-2 pr-3">Outstanding</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {historyLoading ? (
                        <tr>
                          <td colSpan={8} className="py-8 text-center text-slate-400">Loading billing history...</td>
                        </tr>
                      ) : historyInvoices.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-8 text-center text-slate-400">No invoices found for this patient</td>
                        </tr>
                      ) : (
                        historyInvoices.map((inv) => {
                          const balance = Math.max(0, inv.totalMinor - inv.paidMinor);
                          const editable = inv.status === 'UNPAID' || inv.status === 'PARTIAL';
                          const cancellable = inv.status === 'UNPAID' && inv.paidMinor === 0;
                          return (
                            <tr key={inv._id} className="hover:bg-slate-50/70">
                              <td className="py-2.5 pr-3 font-mono font-semibold">{inv.invoiceNumber}</td>
                              <td className="py-2.5 pr-3 text-slate-500">
                                {formatDate(inv.createdAt)}
                                <div className="text-[10px]">Due {formatDate(inv.dueDate)}</div>
                              </td>
                              <td className="py-2.5 pr-3">
                                <div className="font-medium text-slate-900">{inv.departmentName}</div>
                                <div className="text-[11px] text-slate-500">{inv.items.length} item(s)</div>
                              </td>
                              <td className="py-2.5 pr-3 font-semibold">{formatINR(inv.totalMinor)}</td>
                              <td className="py-2.5 pr-3 text-teal-700 font-semibold">{formatINR(inv.paidMinor)}</td>
                              <td className="py-2.5 pr-3 text-rose-700 font-semibold">{formatINR(balance)}</td>
                              <td className="py-2.5 pr-3"><StatusBadge value={inv.status} /></td>
                              <td className="py-2.5 text-right">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    title="View Details"
                                    onClick={() => setDetailInvoice(inv)}
                                    className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                  {editable && (
                                    <button
                                      type="button"
                                      title="Edit Invoice"
                                      onClick={() => openEditModal(inv)}
                                      className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  {cancellable && (
                                    <button
                                      type="button"
                                      title="Cancel Invoice"
                                      onClick={() => {
                                        setCancelInvoice(inv);
                                        setCancelReason('');
                                      }}
                                      className="p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-700"
                                    >
                                      <Ban className="w-3.5 h-3.5" />
                                    </button>
                                  )}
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
              </div>
            </>
          )}
        </div>
      </div>

      {/* Create / Edit Invoice Modal */}
      <Modal
        open={editorOpen}
        title={editingInvoice ? `Edit Invoice — ${editingInvoice.invoiceNumber}` : `Create Invoice — ${selectedPatient?.fullName ?? ''}`}
        onClose={() => setEditorOpen(false)}
      >
        <form onSubmit={handleSaveInvoice} className="space-y-3 max-h-[75vh] overflow-y-auto pr-1">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Department</label>
              <input
                required
                value={departmentName}
                onChange={(e) => setDepartmentName(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Due Date</label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-800">Billable Line Items</label>
              <button
                type="button"
                onClick={() =>
                  setItems((prev) => [...prev, { category: 'CONSULTATION', description: '', qty: 1, unitPriceRupees: 0 }])
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-purple-700 hover:underline"
              >
                <Plus className="w-3.5 h-3.5" /> Add Item
              </button>
            </div>
            {items.map((item, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-slate-50 p-2 rounded-lg border border-slate-200">
                <select
                  aria-label={`Item ${idx + 1} category`}
                  value={item.category}
                  onChange={(e) =>
                    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, category: e.target.value as ServiceCategory } : it)))
                  }
                  className="col-span-3 px-2 py-1.5 rounded border border-slate-300 text-xs bg-white"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
                <input
                  required
                  placeholder="Description"
                  value={item.description}
                  onChange={(e) =>
                    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, description: e.target.value } : it)))
                  }
                  className="col-span-4 px-2 py-1.5 rounded border border-slate-300 text-xs bg-white"
                />
                <input
                  type="number"
                  min={1}
                  required
                  aria-label="Quantity"
                  value={item.qty}
                  onChange={(e) =>
                    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, qty: Number(e.target.value) } : it)))
                  }
                  className="col-span-2 px-2 py-1.5 rounded border border-slate-300 text-xs bg-white"
                />
                <input
                  type="number"
                  min={0}
                  required
                  aria-label="Unit Price INR"
                  value={item.unitPriceRupees}
                  onChange={(e) =>
                    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, unitPriceRupees: Number(e.target.value) } : it)))
                  }
                  className="col-span-2 px-2 py-1.5 rounded border border-slate-300 text-xs bg-white"
                />
                <button
                  type="button"
                  disabled={items.length <= 1}
                  onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                  className="col-span-1 p-1 text-rose-600 disabled:opacity-30"
                  aria-label="Remove item"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Discount Type</label>
              <select
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value as 'FIXED' | 'PERCENT')}
                className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
              >
                <option value="FIXED">Fixed (INR)</option>
                <option value="PERCENT">Percentage (%)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Discount Value</label>
              <input
                type="number"
                min={0}
                value={discountValue}
                onChange={(e) => setDiscountValue(Number(e.target.value))}
                className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tax (%)</label>
              <input
                type="number"
                min={0}
                max={30}
                value={taxPct}
                onChange={(e) => setTaxPct(Number(e.target.value))}
                className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Notes (Optional)</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
              placeholder="Billing remarks or insurance reference..."
            />
          </div>

          <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
            <div className="flex justify-between"><span>Subtotal</span><span>{formatINR(previewTotals.subtotalMinor)}</span></div>
            <div className="flex justify-between text-emerald-700"><span>Discount</span><span>-{formatINR(previewTotals.discountMinor)}</span></div>
            <div className="flex justify-between"><span>Tax ({taxPct}%)</span><span>{formatINR(previewTotals.taxMinor)}</span></div>
            <div className="flex justify-between font-bold text-slate-900 pt-1 border-t border-slate-200">
              <span>Final Payable</span><span>{formatINR(previewTotals.totalMinor)}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold disabled:opacity-50"
          >
            {saving ? 'Saving...' : editingInvoice ? 'Save Invoice Changes' : 'Create Invoice'}
          </button>
        </form>
      </Modal>

      {/* Invoice Detail Modal */}
      <Modal
        open={!!detailInvoice}
        title={`Invoice Details — ${detailInvoice?.invoiceNumber ?? ''}`}
        onClose={() => setDetailInvoice(null)}
      >
        {detailInvoice && (
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Status</span>
              <StatusBadge value={detailInvoice.status} />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Department</span>
              <span className="font-semibold">{detailInvoice.departmentName}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Invoice Date / Due Date</span>
              <span>{formatDate(detailInvoice.createdAt)} / {formatDate(detailInvoice.dueDate)}</span>
            </div>
            <div className="border-t border-slate-200 pt-2 space-y-1.5">
              {detailInvoice.items.map((it, idx) => (
                <div key={idx} className="flex justify-between">
                  <span>{it.description} ({it.category} × {it.qty})</span>
                  <span className="font-semibold">{formatINR(it.totalMinor)}</span>
                </div>
              ))}
            </div>
            <div className="border-t border-slate-200 pt-2 space-y-1">
              <div className="flex justify-between"><span>Subtotal</span><span>{formatINR(detailInvoice.subtotalMinor)}</span></div>
              <div className="flex justify-between"><span>Discount</span><span>-{formatINR(detailInvoice.discountMinor)}</span></div>
              <div className="flex justify-between"><span>Tax</span><span>{formatINR(detailInvoice.taxMinor)}</span></div>
              <div className="flex justify-between font-bold text-slate-900"><span>Total</span><span>{formatINR(detailInvoice.totalMinor)}</span></div>
              <div className="flex justify-between text-teal-700 font-semibold"><span>Paid</span><span>{formatINR(detailInvoice.paidMinor)}</span></div>
            </div>
            {detailInvoice.notes && (
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                <span className="font-semibold">Notes:</span> {detailInvoice.notes}
              </div>
            )}
            {detailInvoice.status === 'CANCELLED' && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800">
                <div><strong>Cancelled By:</strong> {detailInvoice.cancelledByName} ({formatDateTime(detailInvoice.cancelledAt)})</div>
                <div><strong>Reason:</strong> {detailInvoice.cancelledReason}</div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Cancel Invoice Modal */}
      <Modal
        open={!!cancelInvoice}
        title={`Cancel Invoice — ${cancelInvoice?.invoiceNumber ?? ''}`}
        onClose={() => setCancelInvoice(null)}
      >
        <form onSubmit={handleCancelInvoice} className="space-y-3">
          <p className="text-xs text-slate-600">
            Cancelling an invoice preserves its audit history and marks it as <strong>CANCELLED</strong>. This action cannot be undone.
          </p>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Mandatory Cancellation Reason</label>
            <textarea
              required
              minLength={3}
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Enter reason for cancelling this invoice..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={cancelling || cancelReason.trim().length < 3}
            className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold disabled:opacity-50"
          >
            {cancelling ? 'Cancelling...' : 'Confirm Invoice Cancellation'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
