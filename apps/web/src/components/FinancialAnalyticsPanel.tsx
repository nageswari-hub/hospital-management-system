import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Download,
  IndianRupee,
  Receipt,
  RotateCcw,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { apiRequest, formatINR, getToken } from '../lib/api';
import { BarChartCard } from './Charts';
import { KpiCard } from './KpiCard';

interface FinancialAnalyticsData {
  kpis: {
    totalRevenueMinor: number;
    dailyRevenueMinor: number;
    weeklyRevenueMinor: number;
    monthlyRevenueMinor: number;
    annualRevenueMinor: number;
    totalOutstandingMinor: number;
    totalRefundsMinor: number;
    insuranceRevenueMinor: number;
    pendingInsuranceSettlementMinor: number;
    outstandingInvoicesCount: number;
    overdueInvoicesCount: number;
  };
  departmentRevenue: Array<{ department: string; amountMinor: number }>;
  categoryRevenue: Array<{ category: string; amountMinor: number }>;
  paymentMethods: Array<{
    method: string;
    count: number;
    collectedMinor: number;
    refundedMinor: number;
    failedCount: number;
  }>;
  patientOutstanding: Array<{ patientName: string; outstandingMinor: number; invoiceCount: number }>;
  insuranceAnalytics: {
    totalClaims: number;
    submittedClaims: number;
    approvedClaims: number;
    rejectedClaims: number;
    pendingSettlementMinor: number;
    totalSettledMinor: number;
  };
}

export function FinancialAnalyticsPanel() {
  const [data, setData] = useState<FinancialAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  async function loadAnalytics(from = dateFrom, to = dateTo) {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (from) params.set('dateFrom', from);
      if (to) params.set('dateTo', to);
      const qs = params.toString() ? `?${params.toString()}` : '';
      const res = await apiRequest<FinancialAnalyticsData>(`/billing/analytics${qs}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load financial analytics');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAnalytics('', '');
  }, []);

  async function handleExport(format: 'pdf' | 'csv' | 'excel') {
    const params = new URLSearchParams({ format });
    if (dateFrom) params.set('dateFrom', dateFrom);
    if (dateTo) params.set('dateTo', dateTo);
    const token = getToken();
    const res = await fetch(`/api/v1/billing/analytics/export?${params.toString()}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `medcore-financial-report.${format === 'excel' ? 'xls' : format}`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const kpis = data?.kpis;

  return (
    <div className="space-y-5">
      {/* Date Range & Export Controls */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Calendar className="w-4 h-4 text-purple-600" />
          <input
            type="date"
            aria-label="Report start date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
          />
          <span className="text-xs text-slate-400">to</span>
          <input
            type="date"
            aria-label="Report end date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
          />
          <button
            type="button"
            onClick={() => loadAnalytics(dateFrom, dateTo)}
            className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold"
          >
            Apply
          </button>
          <button
            type="button"
            onClick={() => {
              setDateFrom('');
              setDateTo('');
              loadAnalytics('', '');
            }}
            className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Reset
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleExport('pdf')}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0F2942] text-white text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" /> Export PDF
          </button>
          <button
            type="button"
            onClick={() => handleExport('csv')}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <button
            type="button"
            onClick={() => handleExport('excel')}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" /> Export Excel
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Financial Overview KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard title="Total Revenue" value={loading ? '—' : formatINR(kpis?.totalRevenueMinor ?? 0)} icon={IndianRupee} tone="purple" />
        <KpiCard title="Daily Revenue" value={loading ? '—' : formatINR(kpis?.dailyRevenueMinor ?? 0)} icon={TrendingUp} tone="navy" />
        <KpiCard title="Weekly Revenue" value={loading ? '—' : formatINR(kpis?.weeklyRevenueMinor ?? 0)} icon={TrendingUp} tone="purple" />
        <KpiCard title="Monthly Revenue" value={loading ? '—' : formatINR(kpis?.monthlyRevenueMinor ?? 0)} icon={Calendar} tone="indigo" />
        <KpiCard title="Annual Revenue" value={loading ? '—' : formatINR(kpis?.annualRevenueMinor ?? 0)} icon={IndianRupee} tone="teal" />
        <KpiCard
          title="Total Outstanding"
          value={loading ? '—' : formatINR(kpis?.totalOutstandingMinor ?? 0)}
          subtitle={loading ? undefined : `${kpis?.overdueInvoicesCount ?? 0} overdue`}
          icon={Receipt}
          tone="rose"
        />
        <KpiCard title="Total Refunds" value={loading ? '—' : formatINR(kpis?.totalRefundsMinor ?? 0)} icon={RotateCcw} tone="amber" />
        <KpiCard
          title="Pending Settlements"
          value={loading ? '—' : formatINR(kpis?.pendingInsuranceSettlementMinor ?? 0)}
          icon={ShieldCheck}
          tone="purple"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <BarChartCard
          title="Department Revenue"
          valuePrefix="₹"
          barColor="#7C3AED"
          items={(data?.departmentRevenue ?? []).map((d) => ({
            label: d.department,
            value: Math.round(d.amountMinor / 100),
          }))}
        />
        <BarChartCard
          title="Service Category Revenue"
          valuePrefix="₹"
          barColor="#0F2942"
          items={(data?.categoryRevenue ?? []).map((c) => ({
            label: c.category,
            value: Math.round(c.amountMinor / 100),
          }))}
        />
        <BarChartCard
          title="Payment Method Collections"
          valuePrefix="₹"
          barColor="#0D9488"
          items={(data?.paymentMethods ?? []).map((m) => ({
            label: `${m.method.replace(/_/g, ' ')} (${m.count})`,
            value: Math.round(m.collectedMinor / 100),
          }))}
        />
      </div>

      {/* Patient-wise Outstanding Balances */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">Patient-wise Outstanding Balances</h3>
        {(data?.patientOutstanding ?? []).length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">No outstanding patient balances</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase">
                  <th className="py-2 pr-3">Patient Name</th>
                  <th className="py-2 pr-3">Open Invoices</th>
                  <th className="py-2 text-right">Outstanding Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.patientOutstanding ?? []).map((p) => (
                  <tr key={p.patientName}>
                    <td className="py-2 pr-3 font-medium text-slate-900">{p.patientName}</td>
                    <td className="py-2 pr-3 text-slate-600">{p.invoiceCount}</td>
                    <td className="py-2 text-right font-semibold text-rose-700">{formatINR(p.outstandingMinor)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
