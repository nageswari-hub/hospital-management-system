import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Clock,
  CreditCard,
  FileCheck2,
  IndianRupee,
  Plus,
  Receipt,
  Search,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { BarChartCard, DonutChartCard } from '../components/Charts';
import { InvoiceManagementPanel } from '../components/InvoiceManagementPanel';
import { KpiCard } from '../components/KpiCard';
import { Modal } from '../components/Modal';
import { PatientBillingPanel } from '../components/PatientBillingPanel';
import { PaymentManagementPanel } from '../components/PaymentManagementPanel';
import { BillingSettingsPanel } from '../components/BillingSettingsPanel';
import { StatusBadge } from '../components/StatusBadge';
import { apiRequest, formatDate, formatDateTime, formatINR } from '../lib/api';
import type {
  BillingOverviewData,
  DashboardOverview,
  InsuranceClaimRecord,
  InvoiceRecord,
  PatientRecord,
} from '../lib/types';

type RevenueRange = 'daily' | 'weekly' | 'monthly';
type BillingTab = 'overview' | 'patient-billing' | 'invoices';

export type BillingSection =
  | BillingTab
  | 'payments'
  | 'claims'
  | 'analytics'
  | 'notifications'
  | 'settings';

export function BillingDashboard({
  section = 'overview',
}: {
  section?: BillingSection;
}) {
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [billingOverview, setBillingOverview] =
    useState<BillingOverviewData | null>(null);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [claims, setClaims] = useState<InsuranceClaimRecord[]>([]);
  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [activeTab, setActiveTab] = useState<BillingTab>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [revenueRange, setRevenueRange] = useState<RevenueRange>('daily');
  const [txSearch, setTxSearch] = useState('');
  const [txMethod, setTxMethod] = useState('ALL');
  const [txStatus, setTxStatus] = useState('ALL');
  const [txPage, setTxPage] = useState(1);

  const [payInvoice, setPayInvoice] = useState<InvoiceRecord | null>(null);
  const [payForm, setPayForm] = useState({
    method: 'UPI',
    amountRupees: 0,
  });

  const [newInvModal, setNewInvModal] = useState(false);
  const [invForm, setInvForm] = useState({
    patientId: '',
    departmentName: 'Cardiology',
    description: 'OPD Specialist Consultation',
    category: 'CONSULTATION',
    unitRupees: 1200,
  });

  async function loadBillingOverview(
    page = txPage,
    search = txSearch,
    method = txMethod,
    status = txStatus
  ) {
    const params = new URLSearchParams({
      txPage: String(page),
      txLimit: '6',
      txMethod: method,
      txStatus: status,
    });

    if (search.trim()) {
      params.set('txSearch', search.trim());
    }

    const data = await apiRequest<BillingOverviewData>(
      `/billing/overview?${params.toString()}`
    );

    setBillingOverview(data);
  }

  async function load() {
    setLoading(true);
    setError(null);

    try {
      const [dashboardData, invoiceData, claimData, patientData] =
        await Promise.all([
          apiRequest<DashboardOverview>('/dashboard/overview'),
          apiRequest<InvoiceRecord[]>('/billing/invoices'),
          apiRequest<InsuranceClaimRecord[]>('/billing/claims'),
          apiRequest<PatientRecord[]>('/patients'),
        ]);

      setOverview(dashboardData);
      setInvoices(invoiceData);
      setClaims(claimData);
      setPatients(patientData);

      if (patientData.length > 0 && !invForm.patientId) {
        setInvForm((current) => ({
          ...current,
          patientId: patientData[0]._id,
        }));
      }

      await loadBillingOverview(1, txSearch, txMethod, txStatus);
      setTxPage(1);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to load billing dashboard'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (loading) return;

    loadBillingOverview(txPage, txSearch, txMethod, txStatus).catch(
      (err: unknown) => {
        setError(
          err instanceof Error
            ? err.message
            : 'Failed to filter transactions'
        );
      }
    );
  }, [txPage, txMethod, txStatus]);

  async function handleTransactionSearch(e: FormEvent) {
    e.preventDefault();
    setTxPage(1);
    await loadBillingOverview(1, txSearch, txMethod, txStatus);
  }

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
    const claim = claims.find((item) => item._id === id);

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

  function openPaymentModal(invoice: InvoiceRecord) {
    const dueMinor = Math.max(0, invoice.totalMinor - invoice.paidMinor);
    setPayInvoice(invoice);
    setPayForm({
      method: 'UPI',
      amountRupees: Math.round(dueMinor / 100),
    });
  }

  const kpis = billingOverview?.kpis;

  const activeRevenueSeries =
    revenueRange === 'daily'
      ? billingOverview?.charts.dailyRevenue ?? []
      : revenueRange === 'weekly'
        ? billingOverview?.charts.weeklyRevenue ?? []
        : billingOverview?.charts.monthlyRevenue ?? [];

  const revenueTitle =
    revenueRange === 'daily'
      ? 'Daily Revenue (Last 7 Days)'
      : revenueRange === 'weekly'
        ? 'Weekly Revenue (Last 4 Weeks)'
        : 'Monthly Revenue (Last 6 Months)';

  // Route-selected sections take precedence; the overview route keeps its tabs.
  const displayedTab: BillingTab =
    section === 'overview'
      ? activeTab
      : section === 'patient-billing' || section === 'invoices'
        ? section
        : 'overview';

  return (
    <AppShell
      title="Billing, Accounts & Insurance Claims Dashboard"
      subtitle="Real-time hospital revenue analytics, payment ledger, and TPA insurance claims overview"
      dbStatus={overview?.dbStatus}
    >
      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="px-3 py-1 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
          >
            Retry
          </button>
        </div>
      )}

      {section === 'payments' ? (
        <PaymentManagementPanel invoices={invoices} onRefresh={load} />
      ) : section === 'settings' ? (
        <BillingSettingsPanel />
      ) : section !== 'overview' &&
        section !== 'patient-billing' &&
        section !== 'invoices' ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-2 shadow-xs">
          <h3 className="text-base font-semibold text-slate-900 capitalize">
            {section.replace('-', ' ')} Module
          </h3>
          <p className="text-xs text-slate-500">
            This Billing &amp; Claims module is wired to its route and ready for
            feature activation.
          </p>
        </div>
      ) : (
        <>
          {section === 'overview' && (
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
              <button
                type="button"
                onClick={() => setActiveTab('invoices')}
                className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  activeTab === 'invoices'
                    ? 'bg-purple-600 text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                Invoice Management
              </button>
            </div>
          )}

          {displayedTab === 'invoices' ? (
            <InvoiceManagementPanel
              invoices={invoices}
              onRefresh={load}
              onCollectPayment={openPaymentModal}
            />
          ) : displayedTab === 'patient-billing' ? (
            <PatientBillingPanel
              onInvoiceMutated={load}
              onCollectPayment={openPaymentModal}
            />
          ) : (
            <>
              {/* KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <KpiCard
                  title="Total Revenue"
                  value={
                    loading ? '—' : formatINR(kpis?.totalRevenueMinor ?? 0)
                  }
                  subtitle="All settled payments"
                  icon={IndianRupee}
                  tone="purple"
                />
                <KpiCard
                  title="Today's Revenue"
                  value={
                    loading ? '—' : formatINR(kpis?.todayRevenueMinor ?? 0)
                  }
                  subtitle="Collected today"
                  icon={TrendingUp}
                  tone="navy"
                />
                <KpiCard
                  title="Monthly Revenue"
                  value={
                    loading ? '—' : formatINR(kpis?.monthlyRevenueMinor ?? 0)
                  }
                  subtitle="Current month"
                  icon={CalendarDays}
                  tone="purple"
                />
                <KpiCard
                  title="Pending Payments"
                  value={loading ? '—' : kpis?.pendingPaymentsCount ?? 0}
                  subtitle={
                    loading
                      ? undefined
                      : `${formatINR(kpis?.pendingPaymentsMinor ?? 0)} due`
                  }
                  icon={Clock}
                  tone="amber"
                />
                <KpiCard
                  title="Paid Invoices"
                  value={loading ? '—' : kpis?.paidInvoicesCount ?? 0}
                  subtitle="Fully settled"
                  icon={CheckCircle2}
                  tone="teal"
                />
                <KpiCard
                  title="Outstanding Amount"
                  value={
                    loading
                      ? '—'
                      : formatINR(kpis?.outstandingAmountMinor ?? 0)
                  }
                  subtitle="Unpaid & partial balance"
                  icon={Receipt}
                  tone="rose"
                />
                <KpiCard
                  title="Insurance Claims Pending"
                  value={loading ? '—' : kpis?.insuranceClaimsPending ?? 0}
                  subtitle="Submitted / Under Review"
                  icon={FileCheck2}
                  tone="indigo"
                />
                <KpiCard
                  title="Insurance Claims Approved"
                  value={loading ? '—' : kpis?.insuranceClaimsApproved ?? 0}
                  subtitle="Approved & Settled"
                  icon={ShieldCheck}
                  tone="purple"
                />
              </div>

              {/* Revenue Charts & Payment Status Overview */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        {revenueTitle}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Actual payment collections
                      </p>
                    </div>

                    <div
                      className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5"
                      role="group"
                      aria-label="Revenue range"
                    >
                      {(['daily', 'weekly', 'monthly'] as const).map((range) => (
                        <button
                          key={range}
                          type="button"
                          onClick={() => setRevenueRange(range)}
                          className={`px-2.5 py-1 rounded-md text-xs font-semibold capitalize transition-colors ${
                            revenueRange === range
                              ? 'bg-purple-600 text-white shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {range}
                        </button>
                      ))}
                    </div>
                  </div>

                  {activeRevenueSeries.length === 0 ? (
                    <p className="text-sm text-slate-400 py-8 text-center">
                      No revenue data available
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {(() => {
                        const max = Math.max(
                          1,
                          ...activeRevenueSeries.map((item) =>
                            Math.round(item.amountMinor / 100)
                          )
                        );

                        return activeRevenueSeries.map((item) => {
                          const value = Math.round(item.amountMinor / 100);
                          const percentage =
                            value > 0
                              ? Math.max(4, Math.round((value / max) * 100))
                              : 0;

                          return (
                            <div key={item.label}>
                              <div className="flex justify-between text-xs font-medium text-slate-700 mb-1">
                                <span>{item.label}</span>
                                <span className="text-slate-900 font-semibold">
                                  {formatINR(item.amountMinor)}
                                </span>
                              </div>
                              <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-purple-600 transition-all duration-500"
                                  style={{ width: `${percentage}%` }}
                                />
                              </div>
                            </div>
                          );
                        });
                      })()}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-3">
                  <BarChartCard
                    title="Revenue Comparison"
                    subtitle="Month-over-month & dues"
                    valuePrefix="₹"
                    barColor="#0F2942"
                    items={(billingOverview?.charts.revenueComparison ?? []).map(
                      (item) => ({
                        label: item.label,
                        value: Math.round(item.amountMinor / 100),
                      })
                    )}
                  />
                </div>

                <div className="lg:col-span-4">
                  <DonutChartCard
                    title="Payment Status Overview"
                    subtitle="Invoice distribution by status"
                    segments={(
                      billingOverview?.charts.paymentStatusOverview ?? []
                    ).map((segment) => ({
                      label: segment.label,
                      value: segment.count,
                      color: segment.color,
                    }))}
                  />
                </div>
              </div>

              {/* Recent Transactions */}
              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Recent Transactions
                    </h3>
                    <p className="text-xs text-slate-500">
                      Audit-ready payment ledger across UPI, Card, Cash &amp;
                      Insurance
                    </p>
                  </div>

                  <form
                    onSubmit={handleTransactionSearch}
                    className="flex flex-wrap items-center gap-2"
                  >
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="search"
                        aria-label="Search transactions"
                        placeholder="Search TXN, patient, invoice..."
                        value={txSearch}
                        onChange={(event) => setTxSearch(event.target.value)}
                        className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
                      />
                    </div>

                    <select
                      aria-label="Filter by payment method"
                      value={txMethod}
                      onChange={(event) => {
                        setTxMethod(event.target.value);
                        setTxPage(1);
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                    >
                      <option value="ALL">All Methods</option>
                      <option value="UPI">UPI</option>
                      <option value="CARD">Card</option>
                      <option value="CASH">Cash</option>
                      <option value="INSURANCE">Insurance</option>
                      <option value="ONLINE_GATEWAY">Online Gateway</option>
                    </select>

                    <select
                      aria-label="Filter by transaction status"
                      value={txStatus}
                      onChange={(event) => {
                        setTxStatus(event.target.value);
                        setTxPage(1);
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                    >
                      <option value="ALL">All Statuses</option>
                      <option value="COMPLETED">Completed</option>
                      <option value="REFUNDED">Refunded</option>
                    </select>

                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold"
                    >
                      Search
                    </button>
                  </form>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 uppercase">
                        <th className="py-2 pr-3">Transaction ID</th>
                        <th className="py-2 pr-3">Patient Name</th>
                        <th className="py-2 pr-3">Invoice Number</th>
                        <th className="py-2 pr-3">Payment Method</th>
                        <th className="py-2 pr-3">Amount</th>
                        <th className="py-2 pr-3">Payment Date</th>
                        <th className="py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(billingOverview?.transactions.items ?? []).length ===
                      0 ? (
                        <tr>
                          <td
                            colSpan={7}
                            className="py-8 text-center text-slate-400"
                          >
                            {loading
                              ? 'Loading transactions...'
                              : 'No transactions match your filters'}
                          </td>
                        </tr>
                      ) : (
                        (billingOverview?.transactions.items ?? []).map(
                          (transaction) => (
                            <tr
                              key={`${transaction.transactionId}-${transaction.paymentDate}`}
                              className="hover:bg-slate-50/70"
                            >
                              <td className="py-2.5 pr-3 font-mono font-semibold text-purple-700">
                                {transaction.transactionId}
                              </td>
                              <td className="py-2.5 pr-3 font-medium text-slate-900">
                                {transaction.patientName}
                              </td>
                              <td className="py-2.5 pr-3 font-mono text-slate-700">
                                {transaction.invoiceNumber}
                              </td>
                              <td className="py-2.5 pr-3">
                                {transaction.paymentMethod.replace(/_/g, ' ')}
                              </td>
                              <td className="py-2.5 pr-3 font-semibold text-slate-900">
                                {formatINR(transaction.amountMinor)}
                              </td>
                              <td className="py-2.5 pr-3 text-slate-500">
                                {formatDateTime(transaction.paymentDate)}
                              </td>
                              <td className="py-2.5">
                                <StatusBadge value={transaction.status} />
                              </td>
                            </tr>
                          )
                        )
                      )}
                    </tbody>
                  </table>
                </div>

                {billingOverview &&
                  billingOverview.transactions.totalPages > 1 && (
                    <div className="flex items-center justify-between mt-4 pt-3 border-t border-slate-100 text-xs text-slate-600">
                      <span>
                        Page {billingOverview.transactions.page} of{' '}
                        {billingOverview.transactions.totalPages} (
                        {billingOverview.transactions.total} total)
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={txPage <= 1}
                          onClick={() =>
                            setTxPage((page) => Math.max(1, page - 1))
                          }
                          className="px-3 py-1 rounded-lg border border-slate-300 disabled:opacity-40 hover:bg-slate-50"
                        >
                          Previous
                        </button>
                        <button
                          type="button"
                          disabled={
                            txPage >= billingOverview.transactions.totalPages
                          }
                          onClick={() => setTxPage((page) => page + 1)}
                          className="px-3 py-1 rounded-lg border border-slate-300 disabled:opacity-40 hover:bg-slate-50"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  )}
              </div>

              {/* Recent Invoices & Department Breakdown */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        Recent Invoices &amp; Payment Ledger
                      </h3>
                      <p className="text-xs text-slate-500">
                        Latest patient invoices with balance &amp; collection
                        actions
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setNewInvModal(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      New Invoice
                    </button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500 uppercase">
                          <th className="py-2 pr-3">Invoice</th>
                          <th className="py-2 pr-3">Patient</th>
                          <th className="py-2 pr-3">Invoice Date</th>
                          <th className="py-2 pr-3">Total</th>
                          <th className="py-2 pr-3">Paid</th>
                          <th className="py-2 pr-3">Balance</th>
                          <th className="py-2 pr-3">Status</th>
                          <th className="py-2 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {invoices.length === 0 ? (
                          <tr>
                            <td
                              colSpan={8}
                              className="py-8 text-center text-slate-400"
                            >
                              {loading
                                ? 'Loading invoices...'
                                : 'No invoices found'}
                            </td>
                          </tr>
                        ) : (
                          invoices.map((invoice) => {
                            const dueMinor = Math.max(
                              0,
                              invoice.totalMinor - invoice.paidMinor
                            );
                            const isOverdue =
                              invoice.status !== 'PAID' &&
                              invoice.status !== 'REFUNDED' &&
                              invoice.status !== 'CANCELLED' &&
                              new Date(invoice.dueDate) < new Date();

                            return (
                              <tr
                                key={invoice._id}
                                className="hover:bg-slate-50/70"
                              >
                                <td className="py-2.5 pr-3 font-mono font-semibold">
                                  {invoice.invoiceNumber}
                                  <div className="text-[10px] font-sans text-slate-400">
                                    Due {formatDate(invoice.dueDate)}
                                  </div>
                                </td>
                                <td className="py-2.5 pr-3">
                                  <div className="font-semibold text-slate-900">
                                    {invoice.patientId?.fullName}
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    {invoice.departmentName}
                                  </div>
                                </td>
                                <td className="py-2.5 pr-3 text-slate-500">
                                  {formatDate(invoice.createdAt)}
                                </td>
                                <td className="py-2.5 pr-3 font-semibold">
                                  {formatINR(invoice.totalMinor)}
                                </td>
                                <td className="py-2.5 pr-3 text-teal-700 font-semibold">
                                  {formatINR(invoice.paidMinor)}
                                </td>
                                <td className="py-2.5 pr-3 text-rose-700 font-semibold">
                                  {formatINR(dueMinor)}
                                </td>
                                <td className="py-2.5 pr-3">
                                  <StatusBadge
                                    value={isOverdue ? 'OVERDUE' : invoice.status}
                                  />
                                </td>
                                <td className="py-2.5 text-right">
                                  {dueMinor > 0 &&
                                    invoice.status !== 'REFUNDED' &&
                                    invoice.status !== 'CANCELLED' && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          openPaymentModal(invoice)
                                        }
                                        className="px-2.5 py-1 rounded-lg bg-[#0F2942] hover:bg-slate-800 text-white text-[11px] font-semibold"
                                      >
                                        Collect {formatINR(dueMinor)}
                                      </button>
                                    )}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="lg:col-span-4 space-y-5">
                  <BarChartCard
                    title="Department Billing Breakdown"
                    valuePrefix="₹"
                    barColor="#7C3AED"
                    items={(overview?.charts.revenueByDepartment ?? []).map(
                      (item) => ({
                        label: item.department,
                        value: item.amount,
                      })
                    )}
                  />
                </div>
              </div>

              {/* Insurance Claims */}
              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Insurance &amp; TPA Claims Tracker
                  </h3>
                  <span className="inline-flex items-center gap-1 text-xs text-purple-700 font-medium">
                    <CreditCard className="w-3.5 h-3.5" />
                    {claims.length} Claims
                  </span>
                </div>

                {claims.length === 0 ? (
                  <p className="text-sm text-slate-400 py-6 text-center">
                    No insurance claims recorded
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {claims.map((claim) => (
                      <div
                        key={claim._id}
                        className="p-4 rounded-xl border border-slate-200 flex items-center justify-between gap-4"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold">
                              {claim.claimNumber}
                            </span>
                            <StatusBadge value={claim.status} />
                          </div>
                          <div className="text-sm font-semibold text-slate-900 mt-1">
                            {claim.patientId?.fullName} — {claim.providerName}
                          </div>
                          <div className="text-xs text-slate-500">
                            Policy: {claim.policyNumber} • Claimed{' '}
                            {formatINR(claim.claimedMinor)} • Approved{' '}
                            {formatINR(claim.approvedMinor)}
                          </div>
                        </div>

                        {claim.status !== 'APPROVED' &&
                          claim.status !== 'SETTLED' && (
                            <button
                              type="button"
                              onClick={() =>
                                void handleApproveClaim(claim._id)
                              }
                              className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold shrink-0"
                            >
                              Approve Claim
                            </button>
                          )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </>
      )}

      {/* Collect Payment Modal */}
      <Modal
        open={!!payInvoice}
        title={`Record Payment — ${payInvoice?.invoiceNumber ?? ''}`}
        onClose={() => setPayInvoice(null)}
      >
        <form onSubmit={handlePayment} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Payment Method
            </label>
            <select
              value={payForm.method}
              onChange={(event) =>
                setPayForm({
                  ...payForm,
                  method: event.target.value,
                })
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            >
              <option value="UPI">UPI</option>
              <option value="CARD">CARD</option>
              <option value="CASH">CASH</option>
              <option value="INSURANCE">INSURANCE</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Amount (INR)
            </label>
            <input
              type="number"
              min={1}
              required
              value={payForm.amountRupees}
              onChange={(event) =>
                setPayForm({
                  ...payForm,
                  amountRupees: Number(event.target.value),
                })
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold"
          >
            Confirm &amp; Issue Receipt
          </button>
        </form>
      </Modal>

      {/* New Invoice Modal */}
      <Modal
        open={newInvModal}
        title="Generate New Patient Invoice"
        onClose={() => setNewInvModal(false)}
      >
        <form onSubmit={handleCreateInvoice} className="space-y-3">
          <select
            aria-label="Select Patient"
            value={invForm.patientId}
            onChange={(event) =>
              setInvForm({
                ...invForm,
                patientId: event.target.value,
              })
            }
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          >
            {patients.map((patient) => (
              <option key={patient._id} value={patient._id}>
                {patient.fullName} ({patient.mrn})
              </option>
            ))}
          </select>

          <input
            required
            placeholder="Department"
            value={invForm.departmentName}
            onChange={(event) =>
              setInvForm({
                ...invForm,
                departmentName: event.target.value,
              })
            }
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />

          <input
            required
            placeholder="Service Description"
            value={invForm.description}
            onChange={(event) =>
              setInvForm({
                ...invForm,
                description: event.target.value,
              })
            }
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />

          <input
            type="number"
            min={100}
            required
            placeholder="Amount (INR)"
            value={invForm.unitRupees}
            onChange={(event) =>
              setInvForm({
                ...invForm,
                unitRupees: Number(event.target.value),
              })
            }
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-[#0F2942] text-white text-sm font-semibold"
          >
            Create Invoice
          </button>
        </form>
      </Modal>
    </AppShell>
  );
}