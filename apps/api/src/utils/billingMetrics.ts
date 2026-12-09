export interface BillingInvoiceInput {
  _id: string;
  invoiceNumber: string;
  patientName: string;
  departmentName: string;
  totalMinor: number;
  paidMinor: number;
  status: 'UNPAID' | 'PARTIAL' | 'PAID' | 'REFUNDED';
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
  status: 'DRAFT' | 'SUBMITTED' | 'UNDER_REVIEW' | 'APPROVED' | 'PARTIALLY_APPROVED' | 'REJECTED' | 'SETTLED';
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

const VALID_CLAIM_TRANSITIONS: Record<string, string[]> = {
  DRAFT: ['SUBMITTED'],
  SUBMITTED: ['UNDER_REVIEW', 'APPROVED', 'PARTIALLY_APPROVED', 'REJECTED'],
  UNDER_REVIEW: ['APPROVED', 'PARTIALLY_APPROVED', 'REJECTED'],
  APPROVED: ['SETTLED'],
  PARTIALLY_APPROVED: ['SETTLED'],
  REJECTED: [],
  SETTLED: [],
};

export function canTransitionClaimStatus(from: string, to: string): boolean {
  return (VALID_CLAIM_TRANSITIONS[from] ?? []).includes(to);
}

const ALLOWED_CLAIM_MIME_TYPES = new Set(['application/pdf', 'image/png', 'image/jpeg', 'image/webp']);
const MAX_CLAIM_DOC_BYTES = 5 * 1024 * 1024;

export function validateClaimDocument(mimeType: string, sizeBytes: number): { valid: boolean; reason?: string } {
  if (!ALLOWED_CLAIM_MIME_TYPES.has(mimeType)) {
    return { valid: false, reason: 'Unsupported file type. Allowed: PDF, PNG, JPEG, WEBP' };
  }
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_CLAIM_DOC_BYTES) {
    return { valid: false, reason: 'File size must be between 1 byte and 5 MB' };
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
