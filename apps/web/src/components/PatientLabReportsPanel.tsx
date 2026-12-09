import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Download, Eye, FlaskConical, Printer, Search } from 'lucide-react';
import { formatDate, getToken } from '../lib/api';
import type { LabOrderRecord } from '../lib/types';
import { KpiCard } from './KpiCard';
import { Modal } from './Modal';
import { StatusBadge } from './StatusBadge';

interface PatientLabReportsPanelProps {
  labOrders: LabOrderRecord[];
}

export function PatientLabReportsPanel({ labOrders }: PatientLabReportsPanelProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [detailOrder, setDetailOrder] = useState<LabOrderRecord | null>(null);

  const summary = useMemo(() => {
    let ordered = 0;
    let collected = 0;
    let processing = 0;
    let completed = 0;
    let critical = 0;
    for (const l of labOrders) {
      if (l.sampleStatus === 'ORDERED') ordered += 1;
      else if (l.sampleStatus === 'COLLECTED') collected += 1;
      else if (l.sampleStatus === 'PROCESSING') processing += 1;
      else if (l.sampleStatus === 'COMPLETED') completed += 1;
      if (l.flag === 'CRITICAL') critical += 1;
    }
    return { total: labOrders.length, ordered, collected, processing, completed, critical };
  }, [labOrders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return labOrders.filter((l) => {
      if (statusFilter !== 'ALL' && l.sampleStatus !== statusFilter) return false;
      if (q && !`${l.testName} ${l.orderCode} ${l.doctorId?.fullName ?? ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [labOrders, search, statusFilter]);

  async function handleDownloadPdf(order: LabOrderRecord) {
    const token = getToken();
    const res = await fetch(`/api/v1/lab/orders/${order._id}/pdf`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${order.orderCode}-report.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      {summary.critical > 0 && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 flex items-center gap-3 text-xs text-rose-900">
          <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
          <span>
            <strong>Critical Lab Alert:</strong> {summary.critical} report(s) marked as CRITICAL by the laboratory. Please consult your physician promptly.
          </span>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <KpiCard title="Total Lab Tests" value={summary.total} icon={FlaskConical} tone="navy" />
        <KpiCard title="Ordered" value={summary.ordered} icon={Clock} tone="indigo" />
        <KpiCard title="Collected" value={summary.collected} icon={Clock} tone="amber" />
        <KpiCard title="Processing" value={summary.processing} icon={FlaskConical} tone="purple" />
        <KpiCard title="Completed" value={summary.completed} icon={CheckCircle2} tone="teal" />
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Lab Test History & Sample Tracking</h3>
            <p className="text-xs text-slate-500">View sample status, abnormal flags, and download PDF reports</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Search lab reports"
                placeholder="Search test or order #..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <select
              aria-label="Filter by sample status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="ALL">All Statuses</option>
              <option value="ORDERED">Ordered</option>
              <option value="COLLECTED">Collected</option>
              <option value="PROCESSING">Processing</option>
              <option value="COMPLETED">Completed</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto text-xs">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 uppercase">
                <th className="py-2 pr-3">Order #</th>
                <th className="py-2 pr-3">Test Name</th>
                <th className="py-2 pr-3">Ordering Doctor</th>
                <th className="py-2 pr-3">Order Date</th>
                <th className="py-2 pr-3">Sample Status</th>
                <th className="py-2 pr-3">Flag</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr><td colSpan={7} className="py-8 text-center text-slate-400">No lab reports found</td></tr>
              ) : (
                filtered.map((l) => (
                  <tr key={l._id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-3 font-mono font-semibold text-teal-700">{l.orderCode}</td>
                    <td className="py-2.5 pr-3 font-medium text-slate-900">{l.testName}</td>
                    <td className="py-2.5 pr-3">Dr. {l.doctorId?.fullName ?? 'Physician'}</td>
                    <td className="py-2.5 pr-3 text-slate-500">{formatDate(l.createdAt)}</td>
                    <td className="py-2.5 pr-3"><StatusBadge value={l.sampleStatus} /></td>
                    <td className="py-2.5 pr-3"><StatusBadge value={l.flag} /></td>
                    <td className="py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button type="button" title="View Report" onClick={() => setDetailOrder(l)} className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700">
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" title="Download PDF" onClick={() => handleDownloadPdf(l)} className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-teal-700">
                          <Download className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={!!detailOrder} title={`Lab Report — ${detailOrder?.orderCode ?? ''}`} onClose={() => setDetailOrder(null)}>
        {detailOrder && (
          <div className="space-y-3 text-xs">
            <div className="flex justify-between"><span className="text-slate-500">Test</span><span className="font-semibold">{detailOrder.testName} ({detailOrder.category})</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Result</span><span className="font-semibold">{detailOrder.resultValue ?? 'Pending'} {detailOrder.unit ?? ''}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Reference Range</span><span>{detailOrder.referenceRange ?? 'N/A'}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Flag</span><StatusBadge value={detailOrder.flag} /></div>
            <div className="flex justify-between"><span className="text-slate-500">Verified By</span><span>{detailOrder.verifiedByName ?? 'Laboratory Desk'}</span></div>
            <div className="flex gap-2 pt-2">
              <button type="button" onClick={() => handleDownloadPdf(detailOrder)} className="flex-1 inline-flex items-center justify-center gap-1 py-2 rounded-lg bg-teal-600 text-white font-semibold">
                <Download className="w-3.5 h-3.5" /> Download PDF
              </button>
              <button type="button" onClick={() => window.print()} className="flex-1 inline-flex items-center justify-center gap-1 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold">
                <Printer className="w-3.5 h-3.5" /> Print
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
