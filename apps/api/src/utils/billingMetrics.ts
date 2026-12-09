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
  status:
    | 'DRAFT'
    | 'SUBMITTED'
    | 'UNDER_REVIEW'
    | 'APPROVED'
    | 'PARTIALLY_APPROVED'
    | 'REJECTED'
    | 'SETTLED';
  claimedMinor: number;
  approvedMinor: number;
  settledMinor?: number;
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

export interface InvoiceLineItemInput {
  category:
    | 'CONSULTATION'
    | 'BED'
    | 'LAB'
    | 'PHARMACY'
    | 'PROCEDURE'
    | 'EMERGENCY';
  description: string;
  qty: number;
  unitPriceMinor: number;
}

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

function startOfDayUTC(value: Date): Date {
  return new Date(
    Date.UTC(
      value.getUTCFullYear(),
      value.getUTCMonth(),
      value.getUTCDate()
    )
  );
}

export function computeBillingOverview(
  invoices: BillingInvoiceInput[],
  claims: BillingClaimInput[],
  now: Date = new Date()
) {
  const todayStart = startOfDayUTC(now);
  const monthStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
  );
  const prevMonthStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)
  );

  let totalRevenueMinor = 0;
  let todayRevenueMinor = 0;
  let monthlyRevenueMinor = 0;
  let prevMonthRevenueMinor = 0;
  let pendingPaymentsCount = 0;
  let pendingPaymentsMinor = 0;
  let paidInvoicesCount = 0;
  let outstandingAmountMinor = 0;

  const statusBuckets: Record<
    PaymentStatusItem['label'],
    { count: number; amountMinor: number; color: string }
  > = {
    Paid: { count: 0, amountMinor: 0, color: '#10B981' },
    'Partially Paid': { count: 0, amountMinor: 0, color: '#F59E0B' },
    Pending: { count: 0, amountMinor: 0, color: '#7C3AED' },
    Overdue: { count: 0, amountMinor: 0, color: '#EF4444' },
    Cancelled: { count: 0, amountMinor: 0, color: '#94A3B8' },
  };

  const dailyMap = new Map<string, number>();
  for (let i = 6; i >= 0; i--) {
    const date = new Date(todayStart.getTime() - i * 86400_000);
    dailyMap.set(date.toISOString().slice(0, 10), 0);
  }

  const weeklyMap = new Map<string, number>();
  for (let week = 3; week >= 0; week--) {
    weeklyMap.set(`Week -${week === 0 ? 'Current' : week}`, 0);
  }

  const weekKeys = Array.from(weeklyMap.keys());

  const monthlyMap = new Map<string, number>();
  for (let month = 5; month >= 0; month--) {
    const date = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - month, 1)
    );
    const key = date.toLocaleString('en-US', {
      month: 'short',
      year: '2-digit',
      timeZone: 'UTC',
    });
    monthlyMap.set(key, 0);
  }

  const transactions: TransactionRow[] = [];

  for (const invoice of invoices) {
    const dueDate = toDate(invoice.dueDate);
    const balance = Math.max(0, invoice.totalMinor - invoice.paidMinor);

    if (invoice.status !== 'REFUNDED' && invoice.status !== 'CANCELLED') {
      totalRevenueMinor += invoice.paidMinor;
      outstandingAmountMinor += balance;
    }

    if (invoice.status === 'PAID') {
      paidInvoicesCount += 1;
      statusBuckets.Paid.count += 1;
      statusBuckets.Paid.amountMinor += invoice.totalMinor;
    } else if (invoice.status === 'REFUNDED' || invoice.status === 'CANCELLED') {
      statusBuckets.Cancelled.count += 1;
      statusBuckets.Cancelled.amountMinor += invoice.totalMinor;
    } else {
      pendingPaymentsCount += 1;
      pendingPaymentsMinor += balance;

      if (dueDate < todayStart) {
        statusBuckets.Overdue.count += 1;
        statusBuckets.Overdue.amountMinor += balance;
      } else if (invoice.status === 'PARTIAL') {
        statusBuckets['Partially Paid'].count += 1;
        statusBuckets['Partially Paid'].amountMinor += balance;
      } else {
        statusBuckets.Pending.count += 1;
        statusBuckets.Pending.amountMinor += balance;
      }
    }

    for (const payment of invoice.payments ?? []) {
      const paidAt = toDate(payment.paidAt);

      if (invoice.status !== 'REFUNDED' && invoice.status !== 'CANCELLED') {
        if (paidAt >= todayStart) {
          todayRevenueMinor += payment.amountMinor;
        }

        if (paidAt >= monthStart) {
          monthlyRevenueMinor += payment.amountMinor;
        } else if (paidAt >= prevMonthStart && paidAt < monthStart) {
          prevMonthRevenueMinor += payment.amountMinor;
        }

        const dayKey = paidAt.toISOString().slice(0, 10);
        if (dailyMap.has(dayKey)) {
          dailyMap.set(
            dayKey,
            (dailyMap.get(dayKey) ?? 0) + payment.amountMinor
          );
        }

        const diffDays = Math.floor(
          (todayStart.getTime() - startOfDayUTC(paidAt).getTime()) / 86400_000
        );

        if (diffDays >= 0 && diffDays < 28) {
          const weekIndex = 3 - Math.floor(diffDays / 7);
          const weekKey = weekKeys[weekIndex];

          if (weekKey) {
            weeklyMap.set(
              weekKey,
              (weeklyMap.get(weekKey) ?? 0) + payment.amountMinor
            );
          }
        }

        const monthKey = paidAt.toLocaleString('en-US', {
          month: 'short',
          year: '2-digit',
          timeZone: 'UTC',
        });

        if (monthlyMap.has(monthKey)) {
          monthlyMap.set(
            monthKey,
            (monthlyMap.get(monthKey) ?? 0) + payment.amountMinor
          );
        }
      }

      transactions.push({
        transactionId: payment.referenceId,
        patientName: invoice.patientName,
        invoiceNumber: invoice.invoiceNumber,
        paymentMethod: payment.method,
        amountMinor: payment.amountMinor,
        paymentDate: paidAt.toISOString(),
        status: invoice.status === 'REFUNDED' ? 'REFUNDED' : 'COMPLETED',
      });
    }
  }

  transactions.sort(
    (first, second) =>
      new Date(second.paymentDate).getTime() -
      new Date(first.paymentDate).getTime()
  );

  const insuranceClaimsPending = claims.filter(
    (claim) =>
      claim.status === 'SUBMITTED' || claim.status === 'UNDER_REVIEW'
  ).length;

  const insuranceClaimsApproved = claims.filter(
    (claim) => claim.status === 'APPROVED' || claim.status === 'SETTLED'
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

  return {
    kpis,
    charts: {
      dailyRevenue: Array.from(dailyMap.entries()).map(
        ([date, amountMinor]) => ({
          label: date.slice(5),
          amountMinor,
        })
      ),
      weeklyRevenue: Array.from(weeklyMap.entries()).map(
        ([label, amountMinor]) => ({
          label,
          amountMinor,
        })
      ),
      monthlyRevenue: Array.from(monthlyMap.entries()).map(
        ([label, amountMinor]) => ({
          label,
          amountMinor,
        })
      ),
      revenueComparison: [
        {
          label: 'Previous Month',
          amountMinor: prevMonthRevenueMinor,
        },
        {
          label: 'Current Month',
          amountMinor: monthlyRevenueMinor,
        },
        {
          label: 'Outstanding Dues',
          amountMinor: outstandingAmountMinor,
        },
      ],
      paymentStatusOverview: (
        Object.keys(statusBuckets) as Array<PaymentStatusItem['label']>
      ).map((label) => ({
        label,
        ...statusBuckets[label],
      })),
    },
    transactions,
  };
}

export function filterAndPaginateTransactions(
  transactions: TransactionRow[],
  options: {
    search?: string;
    method?: string;
    status?: string;
    page?: number;
    limit?: number;
  }
) {
  const search = options.search?.trim().toLowerCase() ?? '';

  const filtered = transactions.filter((transaction) => {
    if (
      options.method &&
      options.method !== 'ALL' &&
      transaction.paymentMethod !== options.method
    ) {
      return false;
    }

    if (
      options.status &&
      options.status !== 'ALL' &&
      transaction.status !== options.status
    ) {
      return false;
    }

    if (search) {
      const searchableText = (
        `${transaction.transactionId} ` +
        `${transaction.patientName} ` +
        `${transaction.invoiceNumber} ` +
        `${transaction.paymentMethod}`
      ).toLowerCase();

      if (!searchableText.includes(search)) {
        return false;
      }
    }

    return true;
  });

  const limit = Math.min(50, Math.max(1, options.limit ?? 8));
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(totalPages, Math.max(1, options.page ?? 1));
  const start = (page - 1) * limit;

  return {
    items: filtered.slice(start, start + limit),
    total,
    page,
    limit,
    totalPages,
  };
}

export function isInvoiceOverdue(
  status: string,
  dueDate: Date | string,
  totalMinor: number,
  paidMinor: number,
  now: Date = new Date()
): boolean {
  if (
    status === 'PAID' ||
    status === 'REFUNDED' ||
    status === 'CANCELLED' ||
    status === 'DRAFT'
  ) {
    return false;
  }

  const balance = Math.max(0, totalMinor - paidMinor);
  return balance > 0 && toDate(dueDate) < startOfDayUTC(now);
}

const VALID_INVOICE_TRANSITIONS: Record<string, string[]> = {
  DRAFT: ['UNPAID', 'CANCELLED'],
  UNPAID: ['PARTIAL', 'PAID', 'CANCELLED'],
  PARTIAL: ['PAID'],
  PAID: ['REFUNDED'],
  REFUNDED: [],
  CANCELLED: [],
};

export function canTransitionInvoiceStatus(from: string, to: string): boolean {
  return (VALID_INVOICE_TRANSITIONS[from] ?? []).includes(to);
}

export function calculateInvoiceTotals(
  rawItems: InvoiceLineItemInput[],
  discountType: 'FIXED' | 'PERCENT' = 'FIXED',
  discountValue = 0,
  taxPct = 5
) {
  const items = rawItems.map((item) => ({
    ...item,
    totalMinor: item.qty * item.unitPriceMinor,
  }));

  const subtotalMinor = items.reduce(
    (sum, item) => sum + item.totalMinor,
    0
  );

  const rawDiscount =
    discountType === 'PERCENT'
      ? Math.round(
          (subtotalMinor * Math.min(100, Math.max(0, discountValue))) / 100
        )
      : Math.max(0, discountValue);

  const discountMinor = Math.min(subtotalMinor, rawDiscount);
  const taxableMinor = Math.max(0, subtotalMinor - discountMinor);
  const taxMinor = Math.round(
    (taxableMinor * Math.min(30, Math.max(0, taxPct))) / 100
  );
  const totalMinor = taxableMinor + taxMinor;

  return {
    items,
    subtotalMinor,
    discountMinor,
    taxMinor,
    totalMinor,
  };
}

export function validatePaymentAmount(
  remainingMinor: number,
  amountMinor: number
): { valid: boolean; reason?: string } {
  if (!Number.isFinite(amountMinor) || amountMinor <= 0) {
    return {
      valid: false,
      reason: 'Payment amount must be greater than zero',
    };
  }

  if (remainingMinor <= 0) {
    return {
      valid: false,
      reason: 'Invoice is already settled',
    };
  }

  if (amountMinor > remainingMinor) {
    return {
      valid: false,
      reason: 'Payment amount exceeds remaining invoice balance',
    };
  }

  return { valid: true };
}

export function validateRefundAmount(
  paidMinor: number,
  alreadyRefundedMinor: number,
  refundMinor: number
): { valid: boolean; reason?: string } {
  if (!Number.isFinite(refundMinor) || refundMinor <= 0) {
    return {
      valid: false,
      reason: 'Refund amount must be greater than zero',
    };
  }

  const refundableMinor = Math.max(0, paidMinor - alreadyRefundedMinor);

  if (refundMinor > refundableMinor) {
    return {
      valid: false,
      reason: 'Refund amount exceeds refundable payment balance',
    };
  }

  return { valid: true };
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

const ALLOWED_CLAIM_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);
const MAX_CLAIM_DOC_BYTES = 5 * 1024 * 1024;

export function validateClaimDocument(
  mimeType: string,
  sizeBytes: number
): { valid: boolean; reason?: string } {
  if (!ALLOWED_CLAIM_MIME_TYPES.has(mimeType)) {
    return {
      valid: false,
      reason: 'Unsupported file type. Allowed: PDF, PNG, JPEG, WEBP',
    };
  }

  if (
    !Number.isFinite(sizeBytes) ||
    sizeBytes <= 0 ||
    sizeBytes > MAX_CLAIM_DOC_BYTES
  ) {
    return {
      valid: false,
      reason: 'File size must be between 1 byte and 5 MB',
    };
  }

  return { valid: true };
}

export function computeClaimsDashboardMetrics(
  claims: BillingClaimInput[]
) {
  let draftClaims = 0;
  let submittedClaims = 0;
  let underReviewClaims = 0;
  let approvedClaims = 0;
  let rejectedClaims = 0;
  let pendingSettlementMinor = 0;
  let totalSettledMinor = 0;

  for (const claim of claims) {
    if (claim.status === 'DRAFT') {
      draftClaims += 1;
    } else if (claim.status === 'SUBMITTED') {
      submittedClaims += 1;
    } else if (claim.status === 'UNDER_REVIEW') {
      underReviewClaims += 1;
    } else if (
      claim.status === 'APPROVED' ||
      claim.status === 'PARTIALLY_APPROVED'
    ) {
      approvedClaims += 1;
      pendingSettlementMinor += Math.max(
        0,
        claim.approvedMinor - (claim.settledMinor ?? 0)
      );
    } else if (claim.status === 'REJECTED') {
      rejectedClaims += 1;
    } else if (claim.status === 'SETTLED') {
      approvedClaims += 1;
      totalSettledMinor += claim.settledMinor ?? claim.approvedMinor;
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