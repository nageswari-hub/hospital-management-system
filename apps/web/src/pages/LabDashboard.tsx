import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, CheckCircle2, Clock, FlaskConical, Search } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { KpiCard } from '../components/KpiCard';
import { DonutChartCard } from '../components/Charts';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { apiRequest, formatINR } from '../lib/api';
import type { DashboardOverview, LabOrderRecord } from '../lib/types';

export function LabDashboard() {
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [orders, setOrders] = useState<LabOrderRecord[]>([]);
  const [orderSearch, setOrderSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [savingOrderId, setSavingOrderId] = useState<string | null>(null);
  const [editingOrder, setEditingOrder] = useState<LabOrderRecord | null>(null);
  const [form, setForm] = useState({
    sampleStatus: 'COMPLETED',
    resultValue: '',
    referenceRange: '',
    unit: '',
    flag: 'NORMAL',
  });

  async function load() {
    setError('');
    try {
      const [ov, labOrders] = await Promise.all([
        apiRequest<DashboardOverview>('/dashboard/overview'),
        apiRequest<LabOrderRecord[]>('/lab/orders'),
      ]);
      setOverview(ov);
      setOrders(labOrders);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load().catch((e) => setError((e as Error).message));
  }, []);

  async function advanceStage(order: LabOrderRecord, nextStage: 'COLLECTED' | 'PROCESSING') {
    setError('');
    setSuccess('');
    setSavingOrderId(order._id);
    try {
      await apiRequest(`/lab/orders/${order._id}`, {
        method: 'PATCH',
        body: JSON.stringify({ sampleStatus: nextStage }),
      });
      setSuccess(`${order.orderCode} moved to ${nextStage.toLowerCase()}.`);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSavingOrderId(null);
    }
  }

  async function submitResult(e: FormEvent) {
    e.preventDefault();
    if (!editingOrder) return;
    setError('');
    setSuccess('');
    setSavingOrderId(editingOrder._id);
    try {
      await apiRequest(`/lab/orders/${editingOrder._id}`, {
        method: 'PATCH',
        body: JSON.stringify(form),
      });
      setSuccess(`${editingOrder.orderCode} result published.`);
      setEditingOrder(null);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSavingOrderId(null);
    }
  }

  const pending = orders.filter((o) => o.sampleStatus !== 'COMPLETED').length;
  const critical = orders.filter((o) => o.flag === 'CRITICAL').length;
  const completed = orders.filter((o) => o.sampleStatus === 'COMPLETED').length;
  const normalizedOrderSearch = orderSearch.trim().toLowerCase();
  const filteredOrders = orders.filter((order) =>
    [
      order.orderCode,
      order.testName,
      order.patientId?.fullName ?? '',
      order.patientId?.mrn ?? '',
    ].some((value) => value.toLowerCase().includes(normalizedOrderSearch))
  );

  return (
    <AppShell
      title="Laboratory & Diagnostics Dashboard"
      subtitle="Sample collection tracking, analyzer workflow, reference-range validation & critical result alerts"
      dbStatus={overview?.dbStatus}
    >
      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}
      {success && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700">{success}</div>}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard title="Total Lab Orders" value={orders.length} icon={FlaskConical} tone="navy" />
        <KpiCard title="Pending Processing" value={pending} icon={Clock} tone="amber" />
        <KpiCard title="Critical Values" value={critical} icon={AlertTriangle} tone="rose" />
        <KpiCard title="Verified Reports" value={completed} icon={CheckCircle2} tone="teal" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
            <h3 className="text-sm font-semibold text-slate-900">Diagnostics Worklist</h3>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
              <input
                type="search"
                aria-label="Search lab orders by order code, test, or patient"
                placeholder="Search worklist..."
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                className="w-full sm:w-64 pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs"
              />
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase">
                  <th className="py-2 pr-3">Order</th>
                  <th className="py-2 pr-3">Patient & Test</th>
                  <th className="py-2 pr-3">Priority</th>
                  <th className="py-2 pr-3">Stage</th>
                  <th className="py-2 pr-3">Result</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr><td colSpan={6} className="py-8 text-center text-slate-400">Loading lab worklist...</td></tr>
                ) : filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      {normalizedOrderSearch
                        ? 'No matching lab orders found.'
                        : 'No lab orders available.'}
                    </td>
                  </tr>
                ) : filteredOrders.map((o) => (
                  <tr key={o._id}>
                    <td className="py-3 pr-3 font-mono font-semibold text-slate-900">
                      {o.orderCode}
                      <div className="text-[10px] text-slate-400 font-sans">{formatINR(o.priceMinor)}</div>
                    </td>
                    <td className="py-3 pr-3">
                      <div className="font-semibold text-slate-900">{o.testName}</div>
                      <div className="text-[11px] text-slate-500">
                        {o.patientId?.fullName} ({o.patientId?.mrn}) • {o.category}
                      </div>
                    </td>
                    <td className="py-3 pr-3"><StatusBadge value={o.priority} /></td>
                    <td className="py-3 pr-3"><StatusBadge value={o.sampleStatus} /></td>
                    <td className="py-3 pr-3">
                      {o.resultValue ? (
                        <div>
                          <span className="font-semibold">{o.resultValue} {o.unit}</span>
                          <div className="mt-0.5"><StatusBadge value={o.flag} /></div>
                        </div>
                      ) : (
                        <StatusBadge value={o.flag} />
                      )}
                    </td>
                    <td className="py-3 text-right space-x-1.5">
                      {o.sampleStatus === 'ORDERED' && (
                        <button
                          type="button"
                          disabled={savingOrderId === o._id}
                          onClick={() => advanceStage(o, 'COLLECTED')}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-[11px] font-medium"
                        >
                          Collect
                        </button>
                      )}
                      {o.sampleStatus === 'COLLECTED' && (
                        <button
                          type="button"
                          disabled={savingOrderId === o._id}
                          onClick={() => advanceStage(o, 'PROCESSING')}
                          className="px-2.5 py-1 rounded-lg border border-amber-200 bg-amber-50 text-amber-700 text-[11px] font-medium"
                        >
                          Process
                        </button>
                      )}
                      {o.sampleStatus === 'PROCESSING' && (
                        <button
                          type="button"
                          disabled={savingOrderId === o._id}
                          onClick={() => {
                            setEditingOrder(o);
                            setForm({
                              sampleStatus: 'COMPLETED',
                              resultValue: o.resultValue ?? '',
                              referenceRange: o.referenceRange ?? '',
                              unit: o.unit ?? '',
                              flag: 'NORMAL',
                            });
                          }}
                          className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-semibold"
                        >
                          Verify Result
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-4 space-y-5">
          <DonutChartCard
            title="Tests by Lab Specialty"
            subtitle="Distribution of diagnostic workload"
            segments={(overview?.charts.labByCategory ?? []).map((c, idx) => ({
              label: c.category,
              value: c.count,
              color: ['#0D9488', '#0F2942', '#6366F1', '#F59E0B', '#E11D48'][idx % 5],
            }))}
          />
        </div>
      </div>

      <Modal
        open={!!editingOrder}
        title={`Publish Lab Result — ${editingOrder?.orderCode ?? ''}`}
        onClose={() => setEditingOrder(null)}
      >
        <form onSubmit={submitResult} className="space-y-3">
          <div className="text-xs text-slate-600">
            Test: <strong>{editingOrder?.testName}</strong> for <strong>{editingOrder?.patientId?.fullName}</strong>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <input
              required
              placeholder="Result (e.g. 13.8)"
              value={form.resultValue}
              onChange={(e) => setForm({ ...form, resultValue: e.target.value })}
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            <input
              placeholder="Unit (g/dL)"
              value={form.unit}
              onChange={(e) => setForm({ ...form, unit: e.target.value })}
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            <input
              placeholder="Ref Range"
              value={form.referenceRange}
              onChange={(e) => setForm({ ...form, referenceRange: e.target.value })}
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Clinical Flag</label>
            <select
              value={form.flag}
              onChange={(e) => setForm({ ...form, flag: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            >
              <option value="NORMAL">NORMAL</option>
              <option value="HIGH">HIGH</option>
              <option value="LOW">LOW</option>
              <option value="CRITICAL">CRITICAL</option>
            </select>
          </div>
          <button type="submit" disabled={savingOrderId === editingOrder?._id} className="w-full py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold disabled:opacity-60">
            {savingOrderId === editingOrder?._id ? 'Publishing...' : 'Verify & Publish Report'}
          </button>
        </form>
      </Modal>
    </AppShell>
  );
}
