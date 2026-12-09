import { useMemo, useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Download, Eye, Pill, Printer, RefreshCw, Search } from 'lucide-react';
import { apiRequest, formatDate, getToken } from '../lib/api';
import type { PrescriptionRecord } from '../lib/types';
import { KpiCard } from './KpiCard';
import { Modal } from './Modal';
import { StatusBadge } from './StatusBadge';

interface PatientPrescriptionsPanelProps {
  prescriptions: PrescriptionRecord[];
}

export function PatientPrescriptionsPanel({ prescriptions }: PatientPrescriptionsPanelProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [detailRx, setDetailRx] = useState<PrescriptionRecord | null>(null);
  const [refillRx, setRefillRx] = useState<PrescriptionRecord | null>(null);
  const [refillNote, setRefillNote] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const summary = useMemo(() => {
    const active = prescriptions.filter((p) => p.status === 'PENDING').length;
    const dispensed = prescriptions.filter((p) => p.status === 'DISPENSED').length;
    const cancelled = prescriptions.filter((p) => p.status === 'CANCELLED').length;
    return { total: prescriptions.length, active, dispensed, cancelled };
  }, [prescriptions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return prescriptions.filter((p) => {
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      if (q) {
        const meds = p.items.map((i) => i.medicineName).join(' ');
        const hay = `${p.rxNumber} ${p.doctorId?.fullName ?? ''} ${meds}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [prescriptions, search, statusFilter]);

  async function handleDownloadPdf(rx: PrescriptionRecord) {
    const token = getToken();
    const res = await fetch(`/api/v1/pharmacy/prescriptions/${rx._id}/pdf`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${rx.rxNumber}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleRefill(e: FormEvent) {
    e.preventDefault();
    if (!refillRx) return;
    setFeedback(null);
    try {
      await apiRequest(`/pharmacy/prescriptions/${refillRx._id}/refill`, {
        method: 'POST',
        body: JSON.stringify({ note: refillNote.trim() || undefined }),
      });
      setFeedback({ type: 'success', message: `Refill request submitted for ${refillRx.rxNumber} (pending clinician approval).` });
      setRefillRx(null);
      setRefillNote('');
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Refill request failed' });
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

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard title="Total Prescriptions" value={summary.total} icon={Pill} tone="navy" />
        <KpiCard title="Active (Pending)" value={summary.active} icon={Pill} tone="teal" />
        <KpiCard title="Dispensed" value={summary.dispensed} icon={CheckCircle2} tone="indigo" />
        <KpiCard title="Cancelled" value={summary.cancelled} icon={AlertCircle} tone="rose" />
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">My Prescriptions</h3>
            <p className="text-xs text-slate-500">View dosage instructions, download PDFs, and request refills</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Search prescriptions"
                placeholder="Rx #, doctor, medicine..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <select
              aria-label="Filter prescriptions by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="ALL">All Statuses</option>
              <option value="PENDING">Active / Pending</option>
              <option value="DISPENSED">Dispensed</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto text-xs">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 uppercase">
                <th className="py-2 pr-3">Rx #</th>
                <th className="py-2 pr-3">Prescribing Doctor</th>
                <th className="py-2 pr-3">Date</th>
                <th className="py-2 pr-3">Medicines</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr><td colSpan={6} className="py-8 text-center text-slate-400">No prescriptions found</td></tr>
              ) : (
                filtered.map((rx) => (
                  <tr key={rx._id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-3 font-mono font-semibold text-teal-700">{rx.rxNumber}</td>
                    <td className="py-2.5 pr-3">Dr. {rx.doctorId?.fullName ?? 'Physician'}</td>
                    <td className="py-2.5 pr-3 text-slate-500">{formatDate(rx.createdAt)}</td>
                    <td className="py-2.5 pr-3">{rx.items.length} medicine(s)</td>
                    <td className="py-2.5 pr-3"><StatusBadge value={rx.status} /></td>
                    <td className="py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button type="button" title="View Details" onClick={() => setDetailRx(rx)} className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700">
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" title="Download PDF" onClick={() => handleDownloadPdf(rx)} className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-teal-700">
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        {rx.status !== 'CANCELLED' && (
                          <button type="button" title="Request Refill" onClick={() => setRefillRx(rx)} className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-indigo-700">
                            <RefreshCw className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={!!detailRx} title={`Prescription — ${detailRx?.rxNumber ?? ''}`} onClose={() => setDetailRx(null)}>
        {detailRx && (
          <div className="space-y-3 text-xs">
            <div className="flex justify-between"><span className="text-slate-500">Doctor</span><span className="font-semibold">Dr. {detailRx.doctorId?.fullName}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Status</span><StatusBadge value={detailRx.status} /></div>
            <div className="border-t border-slate-200 pt-2 space-y-2">
              {detailRx.items.map((it, idx) => (
                <div key={idx} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="font-semibold text-slate-900">{it.medicineName} ({it.dosage})</div>
                  <div className="text-slate-600">{it.frequency} • {it.durationDays} days • Qty: {it.quantity}</div>
                  {it.instructions && <div className="text-slate-500 mt-0.5">Note: {it.instructions}</div>}
                </div>
              ))}
            </div>
            <div className="flex gap-2 pt-2">
              <button type="button" onClick={() => handleDownloadPdf(detailRx)} className="flex-1 inline-flex items-center justify-center gap-1 py-2 rounded-lg bg-teal-600 text-white font-semibold">
                <Download className="w-3.5 h-3.5" /> Download PDF
              </button>
              <button type="button" onClick={() => window.print()} className="flex-1 inline-flex items-center justify-center gap-1 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold">
                <Printer className="w-3.5 h-3.5" /> Print
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!refillRx} title={`Request Refill — ${refillRx?.rxNumber ?? ''}`} onClose={() => setRefillRx(null)}>
        <form onSubmit={handleRefill} className="space-y-3">
          <p className="text-xs text-slate-600">Refill requests require clinician approval before dispensing.</p>
          <textarea rows={3} placeholder="Optional note for your doctor..." value={refillNote} onChange={(e) => setRefillNote(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs" />
          <button type="submit" className="w-full py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold">Submit Refill Request</button>
        </form>
      </Modal>
    </div>
  );
}
