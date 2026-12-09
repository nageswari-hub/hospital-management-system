import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  FileCheck2,
  FilePlus2,
  FileText,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { apiRequest, formatINR } from '../lib/api';
import type { InsuranceClaimRecord, InvoiceRecord, PatientRecord } from '../lib/types';
import { KpiCard } from './KpiCard';
import { Modal } from './Modal';
import { StatusBadge } from './StatusBadge';

interface InsuranceProviderRecord {
  _id: string;
  name: string;
  code: string;
  email: string;
  phone: string;
  active: boolean;
}

interface InsuranceClaimsPanelProps {
  claims: InsuranceClaimRecord[];
  invoices: InvoiceRecord[];
  patients: PatientRecord[];
  onRefresh: () => Promise<void>;
}

export function InsuranceClaimsPanel({ claims, invoices, patients, onRefresh }: InsuranceClaimsPanelProps) {
  const [providers, setProviders] = useState<InsuranceProviderRecord[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Create Claim Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [claimForm, setClaimForm] = useState({
    patientId: '',
    invoiceId: '',
    providerName: '',
    policyNumber: '',
    claimedRupees: 0,
    treatmentDetails: '',
  });

  // Process Claim Modal
  const [processClaim, setProcessClaim] = useState<InsuranceClaimRecord | null>(null);
  const [processStatus, setProcessStatus] = useState<'APPROVED' | 'PARTIALLY_APPROVED' | 'REJECTED'>('APPROVED');
  const [approvedRupees, setApprovedRupees] = useState(0);
  const [rejectionReason, setRejectionReason] = useState('');

  // Settle Claim Modal
  const [settleClaim, setSettleClaim] = useState<InsuranceClaimRecord | null>(null);
  const [settledRupees, setSettledRupees] = useState(0);
  const [settlementRef, setSettlementRef] = useState('');

  // Provider Modal
  const [providerOpen, setProviderOpen] = useState(false);
  const [providerForm, setProviderForm] = useState({ name: '', code: '', email: '', phone: '' });

  async function loadProviders() {
    try {
      const list = await apiRequest<InsuranceProviderRecord[]>('/billing/providers');
      setProviders(list);
    } catch {
      // ignore if none
    }
  }

  useEffect(() => {
    loadProviders();
  }, []);

  const metrics = useMemo(() => {
    let draft = 0;
    let submitted = 0;
    let underReview = 0;
    let approved = 0;
    let rejected = 0;
    let pendingSettlementMinor = 0;
    let totalSettledMinor = 0;

    for (const c of claims) {
      const cAny = c as unknown as { settledMinor?: number };
      if ((c.status as string) === 'DRAFT') draft += 1;
      else if (c.status === 'SUBMITTED') submitted += 1;
      else if (c.status === 'UNDER_REVIEW') underReview += 1;
      else if (c.status === 'APPROVED' || (c.status as string) === 'PARTIALLY_APPROVED') {
        approved += 1;
        pendingSettlementMinor += Math.max(0, c.approvedMinor - (cAny.settledMinor ?? 0));
      } else if (c.status === 'REJECTED') rejected += 1;
      else if (c.status === 'SETTLED') {
        approved += 1;
        totalSettledMinor += cAny.settledMinor ?? c.approvedMinor;
      }
    }
    return {
      total: claims.length,
      draft,
      submitted,
      underReview,
      approved,
      rejected,
      pendingSettlementMinor,
      totalSettledMinor,
    };
  }, [claims]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return claims.filter((c) => {
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (q) {
        const hay = `${c.claimNumber} ${c.providerName} ${c.policyNumber} ${c.patientId?.fullName ?? ''} ${c.patientId?.mrn ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [claims, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(totalPages, page);
  const pageItems = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  async function handleCreateClaim(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiRequest('/billing/claims', {
        method: 'POST',
        body: JSON.stringify({
          patientId: claimForm.patientId || patients[0]?._id,
          invoiceId: claimForm.invoiceId || invoices[0]?._id,
          providerName: claimForm.providerName,
          policyNumber: claimForm.policyNumber,
          claimedMinor: Math.round(Number(claimForm.claimedRupees) * 100),
          treatmentDetails: claimForm.treatmentDetails || undefined,
        }),
      });
      setFeedback({ type: 'success', message: 'Insurance claim created successfully.' });
      setCreateOpen(false);
      await onRefresh();
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Failed to create claim' });
    }
  }

  async function handleProcessClaim(e: FormEvent) {
    e.preventDefault();
    if (!processClaim) return;
    setFeedback(null);
    try {
      await apiRequest(`/billing/claims/${processClaim._id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: processStatus,
          approvedMinor: processStatus === 'REJECTED' ? 0 : Math.round(Number(approvedRupees) * 100),
          rejectionReason: processStatus === 'REJECTED' ? rejectionReason.trim() : undefined,
        }),
      });
      setFeedback({ type: 'success', message: `Claim ${processClaim.claimNumber} updated to ${processStatus}.` });
      setProcessClaim(null);
      await onRefresh();
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Failed to process claim' });
    }
  }

  async function handleSettleClaim(e: FormEvent) {
    e.preventDefault();
    if (!settleClaim) return;
    setFeedback(null);
    try {
      await apiRequest(`/billing/claims/${settleClaim._id}/settle`, {
        method: 'POST',
        body: JSON.stringify({
          settledMinor: Math.round(Number(settledRupees) * 100),
          settlementReference: settlementRef.trim(),
        }),
      });
      setFeedback({ type: 'success', message: `Claim ${settleClaim.claimNumber} settled.` });
      setSettleClaim(null);
      await onRefresh();
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Failed to settle claim' });
    }
  }

  async function handleCreateProvider(e: FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/billing/providers', {
        method: 'POST',
        body: JSON.stringify(providerForm),
      });
      setFeedback({ type: 'success', message: `Provider ${providerForm.name} added.` });
      setProviderOpen(false);
      setProviderForm({ name: '', code: '', email: '', phone: '' });
      await loadProviders();
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Failed to add provider' });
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

      {/* 8 Claims KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard title="Total Claims" value={metrics.total} icon={FileText} tone="purple" />
        <KpiCard title="Submitted / Review" value={metrics.submitted + metrics.underReview} icon={Clock} tone="amber" />
        <KpiCard title="Approved Claims" value={metrics.approved} icon={ShieldCheck} tone="teal" />
        <KpiCard title="Rejected Claims" value={metrics.rejected} icon={XCircle} tone="rose" />
        <KpiCard title="Draft Claims" value={metrics.draft} icon={FileText} tone="navy" />
        <KpiCard title="Pending Settlement" value={formatINR(metrics.pendingSettlementMinor)} icon={FileCheck2} tone="indigo" />
        <KpiCard title="Total Settled" value={formatINR(metrics.totalSettledMinor)} icon={CheckCircle2} tone="purple" />
        <KpiCard title="Active Providers" value={providers.filter((p) => p.active).length} icon={Building2} tone="navy" />
      </div>

      {/* Claims Table */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Insurance & TPA Claims</h3>
            <p className="text-xs text-slate-500">Track submissions, approvals, partial approvals, rejections, and settlements</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Search claims"
                placeholder="Claim #, patient, provider..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <select
              aria-label="Filter claims by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="ALL">All Statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="SUBMITTED">Submitted</option>
              <option value="UNDER_REVIEW">Under Review</option>
              <option value="APPROVED">Approved</option>
              <option value="PARTIALLY_APPROVED">Partially Approved</option>
              <option value="REJECTED">Rejected</option>
              <option value="SETTLED">Settled</option>
            </select>
            <button
              type="button"
              onClick={() => setProviderOpen(true)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              + Provider
            </button>
            <button
              type="button"
              onClick={() => {
                setClaimForm({
                  patientId: patients[0]?._id ?? '',
                  invoiceId: invoices[0]?._id ?? '',
                  providerName: providers[0]?.name ?? 'Star Health',
                  policyNumber: '',
                  claimedRupees: 0,
                  treatmentDetails: '',
                });
                setCreateOpen(true);
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold"
            >
              <FilePlus2 className="w-3.5 h-3.5" /> New Claim
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 uppercase">
                <th className="py-2 pr-3">Claim #</th>
                <th className="py-2 pr-3">Patient & MRN</th>
                <th className="py-2 pr-3">Provider & Policy</th>
                <th className="py-2 pr-3">Requested</th>
                <th className="py-2 pr-3">Approved</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pageItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">No insurance claims found</td>
                </tr>
              ) : (
                pageItems.map((c) => {
                  const canProcess = c.status === 'SUBMITTED' || c.status === 'UNDER_REVIEW';
                  const canSettle = c.status === 'APPROVED' || (c.status as string) === 'PARTIALLY_APPROVED';
                  return (
                    <tr key={c._id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-3 font-mono font-semibold text-purple-700">{c.claimNumber}</td>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-slate-900">{c.patientId?.fullName}</div>
                        <div className="text-[11px] font-mono text-slate-500">{c.patientId?.mrn}</div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-slate-900">{c.providerName}</div>
                        <div className="text-[11px] font-mono text-slate-500">{c.policyNumber}</div>
                      </td>
                      <td className="py-2.5 pr-3 font-semibold">{formatINR(c.claimedMinor)}</td>
                      <td className="py-2.5 pr-3 text-teal-700 font-semibold">{formatINR(c.approvedMinor)}</td>
                      <td className="py-2.5 pr-3"><StatusBadge value={c.status} /></td>
                      <td className="py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {canProcess && (
                            <button
                              type="button"
                              onClick={() => {
                                setProcessClaim(c);
                                setProcessStatus('APPROVED');
                                setApprovedRupees(Math.round(c.claimedMinor / 100));
                                setRejectionReason('');
                              }}
                              className="px-2.5 py-1 rounded-lg bg-purple-600 text-white text-[11px] font-semibold"
                            >
                              Process
                            </button>
                          )}
                          {canSettle && (
                            <button
                              type="button"
                              onClick={() => {
                                setSettleClaim(c);
                                setSettledRupees(Math.round((c.approvedMinor || c.claimedMinor) / 100));
                                setSettlementRef(`SET-${Date.now().toString(36).toUpperCase()}`);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-[#0F2942] text-white text-[11px] font-semibold"
                            >
                              Settle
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
            <span>Page {safePage} of {totalPages} ({filtered.length} claims)</span>
            <div className="flex items-center gap-2">
              <button type="button" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="px-3 py-1 rounded-lg border border-slate-300 disabled:opacity-40">Previous</button>
              <button type="button" disabled={safePage >= totalPages} onClick={() => setPage((p) => p + 1)} className="px-3 py-1 rounded-lg border border-slate-300 disabled:opacity-40">Next</button>
            </div>
          </div>
        )}
      </div>

      {/* Create Claim Modal */}
      <Modal open={createOpen} title="Submit New Insurance Claim" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreateClaim} className="space-y-3">
          <select value={claimForm.patientId} onChange={(e) => setClaimForm({ ...claimForm, patientId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs">
            {patients.map((p) => <option key={p._id} value={p._id}>{p.fullName} ({p.mrn})</option>)}
          </select>
          <select value={claimForm.invoiceId} onChange={(e) => setClaimForm({ ...claimForm, invoiceId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs">
            {invoices.map((i) => <option key={i._id} value={i._id}>{i.invoiceNumber} — {formatINR(i.totalMinor)}</option>)}
          </select>
          <input required placeholder="Provider / TPA Name" value={claimForm.providerName} onChange={(e) => setClaimForm({ ...claimForm, providerName: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs" />
          <input required placeholder="Policy Number" value={claimForm.policyNumber} onChange={(e) => setClaimForm({ ...claimForm, policyNumber: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs" />
          <input type="number" min={1} required placeholder="Claimed Amount (INR)" value={claimForm.claimedRupees} onChange={(e) => setClaimForm({ ...claimForm, claimedRupees: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs" />
          <button type="submit" className="w-full py-2.5 rounded-xl bg-purple-600 text-white text-sm font-semibold">Submit Claim</button>
        </form>
      </Modal>

      {/* Process Claim Modal */}
      <Modal open={!!processClaim} title={`Process Claim — ${processClaim?.claimNumber ?? ''}`} onClose={() => setProcessClaim(null)}>
        <form onSubmit={handleProcessClaim} className="space-y-3">
          <select value={processStatus} onChange={(e) => setProcessStatus(e.target.value as 'APPROVED' | 'PARTIALLY_APPROVED' | 'REJECTED')} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs">
            <option value="APPROVED">Approve</option>
            <option value="PARTIALLY_APPROVED">Partially Approve</option>
            <option value="REJECTED">Reject</option>
          </select>
          {processStatus !== 'REJECTED' ? (
            <input type="number" min={0} required placeholder="Approved Amount (INR)" value={approvedRupees} onChange={(e) => setApprovedRupees(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs" />
          ) : (
            <textarea required minLength={3} rows={3} placeholder="Mandatory rejection reason..." value={rejectionReason} onChange={(e) => setRejectionReason(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs" />
          )}
          <button type="submit" className="w-full py-2.5 rounded-xl bg-purple-600 text-white text-sm font-semibold">Save Decision</button>
        </form>
      </Modal>

      {/* Settle Claim Modal */}
      <Modal open={!!settleClaim} title={`Settle Claim — ${settleClaim?.claimNumber ?? ''}`} onClose={() => setSettleClaim(null)}>
        <form onSubmit={handleSettleClaim} className="space-y-3">
          <input type="number" min={1} required placeholder="Settled Amount (INR)" value={settledRupees} onChange={(e) => setSettledRupees(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs" />
          <input required placeholder="Settlement Reference" value={settlementRef} onChange={(e) => setSettlementRef(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs" />
          <button type="submit" className="w-full py-2.5 rounded-xl bg-[#0F2942] text-white text-sm font-semibold">Confirm Settlement</button>
        </form>
      </Modal>

      {/* Add Provider Modal */}
      <Modal open={providerOpen} title="Add Insurance Provider / TPA" onClose={() => setProviderOpen(false)}>
        <form onSubmit={handleCreateProvider} className="space-y-3">
          <input required placeholder="Provider Name" value={providerForm.name} onChange={(e) => setProviderForm({ ...providerForm, name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs" />
          <input required placeholder="Provider Code (e.g. STAR)" value={providerForm.code} onChange={(e) => setProviderForm({ ...providerForm, code: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs" />
          <input type="email" required placeholder="Contact Email" value={providerForm.email} onChange={(e) => setProviderForm({ ...providerForm, email: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs" />
          <input required placeholder="Contact Phone" value={providerForm.phone} onChange={(e) => setProviderForm({ ...providerForm, phone: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs" />
          <button type="submit" className="w-full py-2.5 rounded-xl bg-purple-600 text-white text-sm font-semibold">Save Provider</button>
        </form>
      </Modal>
    </div>
  );
}
