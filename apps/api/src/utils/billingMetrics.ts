export interface BillingInvoiceInput {
  _id: string;
  invoiceNumber: string;
  patientName: string;
  departmentName: string;
  totalMinor: number;
  paidMinor: number;
  status: 'DRAFT' | 'UNPAID' | 'PARTIAL' | 'PAID' | 'REFUNDED' | 'CANCELLED';
  dueDate: Date | string;
  createdAt: Date | string;
  payments: Array<{
    method: string;
    amountMinor: number;
    referenceId: string;
    paidAt: Date | string;
    recordedByName: string;
  }>;
}

export interface BillingClaimInput {
  status: 'SUBMITTED' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED' | 'SETTLED';
  claimedMinor: number;
  approvedMinor: number;
}

export interface TransactionRow {
  transactionId: string;
  patientName: string;
  invoiceNumber: string;
  paymentMethod: string;
  amountMinor: number;
  paymentDate: string;
  status: 'COMPLETED' | 'REFUNDED';
}

export interface BillingOverviewKpis {
  totalRevenueMinor: number;
  todayRevenueMinor: number;
  monthlyRevenueMinor: number;
  pendingPaymentsCount: number;
  pendingPaymentsMinor: number;
  paidInvoicesCount: number;
  outstandingAmountMinor: number;
  insuranceClaimsPending: number;
  insuranceClaimsApproved: number;
}

export interface PaymentStatusItem {
  label: 'Paid' | 'Partially Paid' | 'Pending' | 'Overdue' | 'Cancelled';
  count: number;
  amountMinor: number;
  color: string;
}

function toDate(d: Date | string): Date {
  return d instanceof Date ? d : new Date(d);
}

function startOfDayUTC(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

export function computeBillingOverview(
  invoices: BillingInvoiceInput[],
  claims: BillingClaimInput[],
  now: Date = new Date()
) {
  const todayStart = startOfDayUTC(now);
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const prevMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));

  let totalRevenueMinor = 0;
  let todayRevenueMinor = 0;
  let monthlyRevenueMinor = 0;
  let prevMonthRevenueMinor = 0;
  let pendingPaymentsCount = 0;
  let pendingPaymentsMinor = 0;
  let paidInvoicesCount = 0;
  let outstandingAmountMinor = 0;

  const statusBuckets: Record<PaymentStatusItem['label'], { count: number; amountMinor: number; color: string }> = {
    Paid: { count: 0, amountMinor: 0, color: '#10B981' },
    'Partially Paid': { count: 0, amountMinor: 0, color: '#F59E0B' },
    Pending: { count: 0, amountMinor: 0, color: '#7C3AED' },
    Overdue: { count: 0, amountMinor: 0, color: '#EF4444' },
    Cancelled: { count: 0, amountMinor: 0, color: '#94A3B8' },
  };

  // Daily (last 7 days), Weekly (last 4 weeks), Monthly (last 6 months)
  const dailyMap = new Map<string, number>();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(todayStart.getTime() - i * 86400_000);
    const key = d.toISOString().slice(0, 10);
    dailyMap.set(key, 0);
  }

  const weeklyMap = new Map<string, number>();
  for (let w = 3; w >= 0; w--) {
    weeklyMap.set(`Week -${w === 0 ? 'Current' : w}`, 0);
  }
  const weekKeys = Array.from(weeklyMap.keys());

  const monthlyMap = new Map<string, number>();
  for (let m = 5; m >= 0; m--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - m, 1));
    const key = d.toLocaleString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' });
    monthlyMap.set(key, 0);
  }

  const transactions: TransactionRow[] = [];

  for (const inv of invoices) {
    const due = toDate(inv.dueDate);
    const balance = Math.max(0, inv.totalMinor - inv.paidMinor);

    if (inv.status !== 'REFUNDED') {
      totalRevenueMinor += inv.paidMinor;
      outstandingAmountMinor += balance;
    }

    if (inv.status === 'PAID') {
      paidInvoicesCount += 1;
      statusBuckets.Paid.count += 1;
      statusBuckets.Paid.amountMinor += inv.totalMinor;
    } else if (inv.status === 'REFUNDED') {
      statusBuckets.Cancelled.count += 1;
      statusBuckets.Cancelled.amountMinor += inv.totalMinor;
    } else {
      pendingPaymentsCount += 1;
      pendingPaymentsMinor += balance;
      if (due < todayStart) {
        statusBuckets.Overdue.count += 1;
        statusBuckets.Overdue.amountMinor += balance;
      } else if (inv.status === 'PARTIAL') {
        statusBuckets['Partially Paid'].count += 1;
        statusBuckets['Partially Paid'].amountMinor += balance;
      } else {
        statusBuckets.Pending.count += 1;
        statusBuckets.Pending.amountMinor += balance;
      }
    }

    for (const p of inv.payments ?? []) {
      const paidAt = toDate(p.paidAt);
      if (inv.status !== 'REFUNDED') {
        if (paidAt >= todayStart) {
          todayRevenueMinor += p.amountMinor;
        }
        if (paidAt >= monthStart) {
          monthlyRevenueMinor += p.amountMinor;
        } else if (paidAt >= prevMonthStart && paidAt < monthStart) {
          prevMonthRevenueMinor += p.amountMinor;
        }

        const dayKey = paidAt.toISOString().slice(0, 10);
        if (dailyMap.has(dayKey)) {
          dailyMap.set(dayKey, (dailyMap.get(dayKey) ?? 0) + p.amountMinor);
        }

        const diffDays = Math.floor((todayStart.getTime() - startOfDayUTC(paidAt).getTime()) / 86400_000);
        if (diffDays >= 0 && diffDays < 28) {
          const weekIdx = 3 - Math.floor(diffDays / 7);
          const wKey = weekKeys[weekIdx];
          if (wKey) {
            weeklyMap.set(wKey, (weeklyMap.get(wKey) ?? 0) + p.amountMinor);
          }
        }

        const mKey = paidAt.toLocaleString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' });
        if (monthlyMap.has(mKey)) {
          monthlyMap.set(mKey, (monthlyMap.get(mKey) ?? 0) + p.amountMinor);
        }
      }

      transactions.push({
        transactionId: p.referenceId,
        patientName: inv.patientName,
        invoiceNumber: inv.invoiceNumber,
        paymentMethod: p.method,
        amountMinor: p.amountMinor,
        paymentDate: paidAt.toISOString(),
        status: inv.status === 'REFUNDED' ? 'REFUNDED' : 'COMPLETED',
      });
    }
  }

  transactions.sort((a, b) => new Date(b.paymentDate).getTime() - new Date(a.paymentDate).getTime());

  const insuranceClaimsPending = claims.filter(
    (c) => c.status === 'SUBMITTED' || c.status === 'UNDER_REVIEW'
  ).length;
  const insuranceClaimsApproved = claims.filter(
    (c) => c.status === 'APPROVED' || c.status === 'SETTLED'
  ).length;

  const kpis: BillingOverviewKpis = {
    totalRevenueMinor,
    todayRevenueMinor,
    monthlyRevenueMinor,
    pendingPaymentsCount,
    pendingPaymentsMinor,
    paidInvoicesCount,
    outstandingAmountMinor,
    insuranceClaimsPending,
    insuranceClaimsApproved,
  };

  const dailyRevenue = Array.from(dailyMap.entries()).map(([date, amountMinor]) => ({
    label: date.slice(5),
    amountMinor,
  }));

  const weeklyRevenue = Array.from(weeklyMap.entries()).map(([label, amountMinor]) => ({
    label,
    amountMinor,
  }));

  const monthlyRevenue = Array.from(monthlyMap.entries()).map(([label, amountMinor]) => ({
    label,
    amountMinor,
  }));

  const revenueComparison = [
    { label: 'Previous Month', amountMinor: prevMonthRevenueMinor },
    { label: 'Current Month', amountMinor: monthlyRevenueMinor },
    { label: 'Outstanding Dues', amountMinor: outstandingAmountMinor },
  ];

  const paymentStatusOverview: PaymentStatusItem[] = (
    Object.keys(statusBuckets) as Array<PaymentStatusItem['label']>
  ).map((label) => ({
    label,
    ...statusBuckets[label],
  }));

  return {
    kpis,
    charts: {
      dailyRevenue,
      weeklyRevenue,
      monthlyRevenue,
      revenueComparison,
      paymentStatusOverview,
    },
    transactions,
  };
}

export function filterAndPaginateTransactions(
  transactions: TransactionRow[],
  opts: {
    search?: string;
    method?: string;
    status?: string;
    page?: number;
    limit?: number;
  }
) {
  const searchLower = opts.search?.trim().toLowerCase() ?? '';
  const filtered = transactions.filter((t) => {
    if (opts.method && opts.method !== 'ALL' && t.paymentMethod !== opts.method) return false;
    if (opts.status && opts.status !== 'ALL' && t.status !== opts.status) return false;
    if (searchLower) {
      const hay = `${t.transactionId} ${t.patientName} ${t.invoiceNumber} ${t.paymentMethod}`.toLowerCase();
      if (!hay.includes(searchLower)) return false;
    }
    return true;
  });

  const limit = Math.min(50, Math.max(1, opts.limit ?? 8));
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(totalPages, Math.max(1, opts.page ?? 1));
  const start = (page - 1) * limit;

  return {
    items: filtered.slice(start, start + limit),
    total,
    page,
    limit,
    totalPages,
  };
}

export function validatePaymentAmount(remainingMinor: number, amountMinor: number): { valid: boolean; reason?: string } {
  if (!Number.isFinite(amountMinor) || amountMinor <= 0) {
    return { valid: false, reason: 'Payment amount must be greater than zero' };
  }
  if (remainingMinor <= 0) {
    return { valid: false, reason: 'Invoice is already settled' };
  }
  if (amountMinor > remainingMinor) {
    return { valid: false, reason: 'Payment amount exceeds remaining invoice balance' };
  }
  return { valid: true };
}

export function validateRefundAmount(
  paidMinor: number,
  alreadyRefundedMinor: number,
  refundMinor: number
): { valid: boolean; reason?: string } {
  if (!Number.isFinite(refundMinor) || refundMinor <= 0) {
    return { valid: false, reason: 'Refund amount must be greater than zero' };
  }
  const refundable = Math.max(0, paidMinor - alreadyRefundedMinor);
  if (refundMinor > refundable) {
    return { valid: false, reason: 'Refund amount exceeds refundable payment balance' };
  }
  return { valid: true };
}

export function computeClaimsDashboardMetrics(
  claims: Array<{ status: string; claimedMinor: number; approvedMinor: number; settledMinor?: number }>
) {
  let draftClaims = 0;
  let submittedClaims = 0;
  let underReviewClaims = 0;
  let approvedClaims = 0;
  let rejectedClaims = 0;
  let pendingSettlementMinor = 0;
  let totalSettledMinor = 0;

  for (const c of claims) {
    if (c.status === 'DRAFT') draftClaims += 1;
    else if (c.status === 'SUBMITTED') submittedClaims += 1;
    else if (c.status === 'UNDER_REVIEW') underReviewClaims += 1;
    else if (c.status === 'APPROVED' || c.status === 'PARTIALLY_APPROVED') {
      approvedClaims += 1;
      pendingSettlementMinor += Math.max(0, c.approvedMinor - (c.settledMinor ?? 0));
    } else if (c.status === 'REJECTED') rejectedClaims += 1;
    else if (c.status === 'SETTLED') {
      approvedClaims += 1;
      totalSettledMinor += c.settledMinor ?? c.approvedMinor;
    }
  }

  return {
    totalClaims: claims.length,
    draftClaims,
    submittedClaims,
    underReviewClaims,
    approvedClaims,
    rejectedClaims,
    pendingSettlementMinor,
    totalSettledMinor,
  };
}

export interface AnalyticsInvoiceInput extends BillingInvoiceInput {
  items?: Array<{
    category: string;
    totalMinor: number;
  }>;
}

export function computeFinancialAnalytics(
  invoices: AnalyticsInvoiceInput[],
  claims: Array<{ status: string; claimedMinor: number; approvedMinor: number; settledMinor?: number; createdAt?: Date | string }>,
  opts: { dateFrom?: Date; dateTo?: Date; now?: Date } = {}
) {
  const now = opts.now ?? new Date();
  const todayStart = startOfDayUTC(now);
  const weekStart = new Date(todayStart.getTime() - 6 * 86400_000);
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const yearStart = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));

  const inRange = (d: Date) => {
    if (opts.dateFrom && d < opts.dateFrom) return false;
    if (opts.dateTo && d > opts.dateTo) return false;
    return true;
  };

  let totalRevenueMinor = 0;
  let dailyRevenueMinor = 0;
  let weeklyRevenueMinor = 0;
  let monthlyRevenueMinor = 0;
  let annualRevenueMinor = 0;
  let totalOutstandingMinor = 0;
  let totalRefundsMinor = 0;
  let insuranceRevenueMinor = 0;
  let outstandingInvoicesCount = 0;
  let overdueInvoicesCount = 0;

  const deptMap = new Map<string, number>();
  const categoryMap = new Map<string, number>();
  const methodMap = new Map<string, { count: number; collectedMinor: number; refundedMinor: number; failedCount: number }>();
  const patientOutstandingMap = new Map<string, { patientName: string; outstandingMinor: number; invoiceCount: number }>();

  for (const inv of invoices) {
    const createdAt = toDate(inv.createdAt);
    if (!inRange(createdAt)) continue;

    if (inv.status !== 'REFUNDED' && inv.status !== 'CANCELLED' && inv.status !== 'DRAFT') {
      const balance = Math.max(0, inv.totalMinor - inv.paidMinor);
      totalOutstandingMinor += balance;
      if (balance > 0) {
        outstandingInvoicesCount += 1;
        if (toDate(inv.dueDate) < todayStart) overdueInvoicesCount += 1;
        const existing = patientOutstandingMap.get(inv.patientName) ?? {
          patientName: inv.patientName,
          outstandingMinor: 0,
          invoiceCount: 0,
        };
        existing.outstandingMinor += balance;
        existing.invoiceCount += 1;
        patientOutstandingMap.set(inv.patientName, existing);
      }

      deptMap.set(inv.departmentName, (deptMap.get(inv.departmentName) ?? 0) + inv.totalMinor);
      for (const item of inv.items ?? []) {
        categoryMap.set(item.category, (categoryMap.get(item.category) ?? 0) + item.totalMinor);
      }
    }

    for (const p of inv.payments ?? []) {
      const pAny = p as unknown as { status?: string; refundedMinor?: number };
      const paidAt = toDate(p.paidAt);
      const refunded = pAny.refundedMinor ?? 0;
      totalRefundsMinor += refunded;

      const mStats = methodMap.get(p.method) ?? { count: 0, collectedMinor: 0, refundedMinor: 0, failedCount: 0 };
      mStats.count += 1;
      mStats.refundedMinor += refunded;
      if (pAny.status === 'FAILED') {
        mStats.failedCount += 1;
      } else if (inv.status !== 'REFUNDED' && inv.status !== 'CANCELLED') {
        mStats.collectedMinor += p.amountMinor;
        totalRevenueMinor += p.amountMinor;
        if (paidAt >= todayStart) dailyRevenueMinor += p.amountMinor;
        if (paidAt >= weekStart) weeklyRevenueMinor += p.amountMinor;
        if (paidAt >= monthStart) monthlyRevenueMinor += p.amountMinor;
        if (paidAt >= yearStart) annualRevenueMinor += p.amountMinor;
        if (p.method === 'INSURANCE') insuranceRevenueMinor += p.amountMinor;
      }
      methodMap.set(p.method, mStats);
    }
  }

  const claimMetrics = computeClaimsDashboardMetrics(claims);

  return {
    kpis: {
      totalRevenueMinor,
      dailyRevenueMinor,
      weeklyRevenueMinor,
      monthlyRevenueMinor,
      annualRevenueMinor,
      totalOutstandingMinor,
      totalRefundsMinor,
      insuranceRevenueMinor,
      pendingInsuranceSettlementMinor: claimMetrics.pendingSettlementMinor,
      outstandingInvoicesCount,
      overdueInvoicesCount,
    },
    departmentRevenue: Array.from(deptMap.entries()).map(([department, amountMinor]) => ({ department, amountMinor })),
    categoryRevenue: Array.from(categoryMap.entries()).map(([category, amountMinor]) => ({ category, amountMinor })),
    paymentMethods: Array.from(methodMap.entries()).map(([method, stats]) => ({ method, ...stats })),
    patientOutstanding: Array.from(patientOutstandingMap.values()).sort((a, b) => b.outstandingMinor - a.outstandingMinor),
    insuranceAnalytics: claimMetrics,
  };
}

export function generateFinancialReportCsv(
  analytics: ReturnType<typeof computeFinancialAnalytics>,
  dateRangeLabel: string
): string {
  const rows: string[] = [
    'MedCore HMS - Financial Analytics Report',
    `Date Range,${dateRangeLabel}`,
    `Generated At,${new Date().toISOString()}`,
    '',
    'Metric,Amount (INR)',
    `Total Revenue,${(analytics.kpis.totalRevenueMinor / 100).toFixed(2)}`,
    `Daily Revenue,${(analytics.kpis.dailyRevenueMinor / 100).toFixed(2)}`,
    `Weekly Revenue,${(analytics.kpis.weeklyRevenueMinor / 100).toFixed(2)}`,
    `Monthly Revenue,${(analytics.kpis.monthlyRevenueMinor / 100).toFixed(2)}`,
    `Annual Revenue,${(analytics.kpis.annualRevenueMinor / 100).toFixed(2)}`,
    `Total Outstanding,${(analytics.kpis.totalOutstandingMinor / 100).toFixed(2)}`,
    `Total Refunds,${(analytics.kpis.totalRefundsMinor / 100).toFixed(2)}`,
    '',
    'Department,Billed Amount (INR)',
    ...analytics.departmentRevenue.map((d) => `"${d.department}",${(d.amountMinor / 100).toFixed(2)}`),
    '',
    'Payment Method,Count,Collected (INR),Refunded (INR)',
    ...analytics.paymentMethods.map(
      (m) => `${m.method},${m.count},${(m.collectedMinor / 100).toFixed(2)},${(m.refundedMinor / 100).toFixed(2)}`
    ),
  ];
  return rows.join('\n');
}
