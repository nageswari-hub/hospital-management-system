import { useEffect, useState, type FormEvent } from 'react';
import { CreditCard, FileCheck2, IndianRupee, Plus, Receipt } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { KpiCard } from '../components/KpiCard';
import { BarChartCard } from '../components/Charts';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { PatientBillingPanel } from '../components/PatientBillingPanel';
import { apiRequest, formatDate, formatINR } from '../lib/api';
import type { DashboardOverview, InsuranceClaimRecord, InvoiceRecord, PatientRecord } from '../lib/types';

export function BillingDashboard() {
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [claims, setClaims] = useState<InsuranceClaimRecord[]>([]);
  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [activeTab, setActiveTab] = useState<'overview' | 'patient-billing'>('overview');
  const [payInvoice, setPayInvoice] = useState<InvoiceRecord | null>(null);
  const [payForm, setPayForm] = useState({ method: 'UPI', amountRupees: 0 });
  const [newInvModal, setNewInvModal] = useState(false);
  const [invForm, setInvForm] = useState({
    patientId: '',
    departmentName: 'Cardiology',
    description: 'OPD Specialist Consultation',
    category: 'CONSULTATION',
    unitRupees: 1200,
  });

  async function load() {
    const [ov, invs, clms, pts] = await Promise.all([
      apiRequest<DashboardOverview>('/dashboard/overview'),
      apiRequest<InvoiceRecord[]>('/billing/invoices'),
      apiRequest<InsuranceClaimRecord[]>('/billing/claims'),
      apiRequest<PatientRecord[]>('/patients'),
    ]);
    setOverview(ov);
    setInvoices(invs);
    setClaims(clms);
    setPatients(pts);
    if (pts.length > 0 && !invForm.patientId) setInvForm((p) => ({ ...p, patientId: pts[0]._id }));
  }

  useEffect(() => {
    load().catch(console.error);
  }, []);

  async function handlePayment(e: FormEvent) {
    e.preventDefault();
    if (!payInvoice) return;
    await apiRequest(`/billing/invoices/${payInvoice._id}/pay`, {
      method: 'POST',
      body: JSON.stringify({
        method: payForm.method,
        amountMinor: Math.round(Number(payForm.amountRupees) * 100),
      }),
    });
    setPayInvoice(null);
    await load();
  }

  async function handleCreateInvoice(e: FormEvent) {
    e.preventDefault();
    await apiRequest('/billing/invoices', {
      method: 'POST',
      body: JSON.stringify({
        patientId: invForm.patientId,
        departmentName: invForm.departmentName,
        items: [
          {
            category: invForm.category,
            description: invForm.description,
            qty: 1,
            unitPriceMinor: Math.round(Number(invForm.unitRupees) * 100),
          },
        ],
      }),
    });
    setNewInvModal(false);
    await load();
  }

  async function handleApproveClaim(id: string) {
    const claim = claims.find((c) => c._id === id);
    await apiRequest(`/billing/claims/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        status: 'APPROVED',
        approvedMinor: claim?.claimedMinor ?? 0,
        remarks: 'Verified & approved by Billing Desk',
      }),
    });
    await load();
  }

  const collected = invoices.reduce((s, i) => s + i.paidMinor, 0);
  const outstanding = invoices.reduce((s, i) => s + Math.max(0, i.totalMinor - i.paidMinor), 0);

  return (
    <AppShell
      title="Billing, Accounts & Insurance Claims Dashboard"
      subtitle="Minor-unit ledger integrity, multi-mode payments (UPI/Card/Cash) & TPA insurance claims"
      dbStatus={overview?.dbStatus}
    >
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === 'overview'
              ? 'bg-purple-600 text-white shadow-xs'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          Dashboard Overview
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('patient-billing')}
          className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === 'patient-billing'
              ? 'bg-purple-600 text-white shadow-xs'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          Patient Billing Management
        </button>
      </div>

      {activeTab === 'patient-billing' ? (
        <PatientBillingPanel
          onInvoiceMutated={load}
          onCollectPayment={(inv) => {
            const dueMinor = Math.max(0, inv.totalMinor - inv.paidMinor);
            setPayInvoice(inv);
            setPayForm({ method: 'UPI', amountRupees: Math.round(dueMinor / 100) });
          }}
        />
      ) : (
        <>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard title="Total Collected" value={formatINR(collected)} icon={IndianRupee} tone="teal" />
        <KpiCard title="Outstanding Dues" value={formatINR(outstanding)} icon={Receipt} tone="rose" />
        <KpiCard title="Total Invoices" value={invoices.length} icon={CreditCard} tone="navy" />
        <KpiCard title="Insurance Claims" value={claims.length} icon={FileCheck2} tone="indigo" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-slate-900">Patient Invoices & Payment Ledger</h3>
            <button
              type="button"
              onClick={() => setNewInvModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F2942] text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> New Invoice
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase">
                  <th className="py-2 pr-3">Invoice</th>
                  <th className="py-2 pr-3">Patient</th>
                  <th className="py-2 pr-3">Total</th>
                  <th className="py-2 pr-3">Paid</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.map((inv) => {
                  const dueMinor = Math.max(0, inv.totalMinor - inv.paidMinor);
                  return (
                    <tr key={inv._id}>
                      <td className="py-2.5 pr-3 font-mono font-semibold">
                        {inv.invoiceNumber}
                        <div className="text-[10px] font-sans text-slate-400">Due {formatDate(inv.dueDate)}</div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-slate-900">{inv.patientId?.fullName}</div>
                        <div className="text-[11px] text-slate-500">{inv.departmentName}</div>
                      </td>
                      <td className="py-2.5 pr-3 font-semibold">{formatINR(inv.totalMinor)}</td>
                      <td className="py-2.5 pr-3 text-teal-700 font-semibold">{formatINR(inv.paidMinor)}</td>
                      <td className="py-2.5 pr-3"><StatusBadge value={inv.status} /></td>
                      <td className="py-2.5 text-right">
                        {dueMinor > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setPayInvoice(inv);
                              setPayForm({ method: 'UPI', amountRupees: Math.round(dueMinor / 100) });
                            }}
                            className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-semibold"
                          >
                            Collect {formatINR(dueMinor)}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-4 space-y-5">
          <BarChartCard
            title="Department Billing Breakdown"
            valuePrefix="₹"
            barColor="#4F46E5"
            items={(overview?.charts.revenueByDepartment ?? []).map((r) => ({
              label: r.department,
              value: r.amount,
            }))}
          />
        </div>
      </div>

      {/* Insurance Claims */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">Insurance & TPA Claims Tracker</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {claims.map((c) => (
            <div key={c._id} className="p-4 rounded-xl border border-slate-200 flex items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold">{c.claimNumber}</span>
                  <StatusBadge value={c.status} />
                </div>
                <div className="text-sm font-semibold text-slate-900 mt-1">
                  {c.patientId?.fullName} — {c.providerName}
                </div>
                <div className="text-xs text-slate-500">
                  Policy: {c.policyNumber} • Claimed {formatINR(c.claimedMinor)} • Approved {formatINR(c.approvedMinor)}
                </div>
              </div>
              {c.status !== 'APPROVED' && c.status !== 'SETTLED' && (
                <button
                  type="button"
                  onClick={() => handleApproveClaim(c._id)}
                  className="px-3 py-1.5 rounded-lg bg-[#0F2942] text-white text-xs font-semibold shrink-0"
                >
                  Approve Claim
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
        </>
      )}

      {/* Collect Payment Modal */}
      <Modal open={!!payInvoice} title={`Record Payment — ${payInvoice?.invoiceNumber ?? ''}`} onClose={() => setPayInvoice(null)}>
        <form onSubmit={handlePayment} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Payment Method</label>
            <select
              value={payForm.method}
              onChange={(e) => setPayForm({ ...payForm, method: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            >
              <option value="UPI">UPI</option>
              <option value="CARD">CARD</option>
              <option value="CASH">CASH</option>
              <option value="INSURANCE">INSURANCE</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Amount (INR)</label>
            <input
              type="number"
              min={1}
              required
              value={payForm.amountRupees}
              onChange={(e) => setPayForm({ ...payForm, amountRupees: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <button type="submit" className="w-full py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold">
            Confirm & Issue Receipt
          </button>
        </form>
      </Modal>

      {/* New Invoice Modal */}
      <Modal open={newInvModal} title="Generate New Patient Invoice" onClose={() => setNewInvModal(false)}>
        <form onSubmit={handleCreateInvoice} className="space-y-3">
          <select
            value={invForm.patientId}
            onChange={(e) => setInvForm({ ...invForm, patientId: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          >
            {patients.map((p) => (
              <option key={p._id} value={p._id}>{p.fullName} ({p.mrn})</option>
            ))}
          </select>
          <input
            required
            placeholder="Department"
            value={invForm.departmentName}
            onChange={(e) => setInvForm({ ...invForm, departmentName: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
          <input
            required
            placeholder="Service Description"
            value={invForm.description}
            onChange={(e) => setInvForm({ ...invForm, description: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
          <input
            type="number"
            min={100}
            required
            placeholder="Amount (INR)"
            value={invForm.unitRupees}
            onChange={(e) => setInvForm({ ...invForm, unitRupees: Number(e.target.value) })}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
          <button type="submit" className="w-full py-2.5 rounded-xl bg-[#0F2942] text-white text-sm font-semibold">
            Create Invoice
          </button>
        </form>
      </Modal>
    </AppShell>
  );
}
