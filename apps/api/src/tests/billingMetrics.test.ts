import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateInvoiceTotals,
  canTransitionClaimStatus,
  canTransitionInvoiceStatus,
  computeBillingOverview,
  computeClaimsDashboardMetrics,
  computeFinancialAnalytics,
  filterAndPaginateTransactions,
  generateFinancialReportCsv,
  isInvoiceOverdue,
  validateClaimDocument,
  type BillingClaimInput,
  type BillingInvoiceInput,
} from '../utils/billingMetrics.js';
import { generateInvoicePdfBuffer } from '../utils/invoicePdf.js';

const fixedNow = new Date('2026-12-09T10:00:00.000Z');

const sampleInvoices: BillingInvoiceInput[] = [
  {
    _id: 'inv-1',
    invoiceNumber: 'INV-05001',
    patientName: 'Aarav Sharma',
    departmentName: 'Cardiology',
    totalMinor: 250000,
    paidMinor: 250000,
    status: 'PAID',
    dueDate: '2026-12-15T00:00:00.000Z',
    createdAt: '2026-12-09T08:00:00.000Z',
    payments: [
      {
        method: 'UPI',
        amountMinor: 250000,
        referenceId: 'TXN-1001',
        paidAt: '2026-12-09T09:00:00.000Z',
        recordedByName: 'Billing Desk',
      },
    ],
  },
  {
    _id: 'inv-2',
    invoiceNumber: 'INV-05002',
    patientName: 'Priya Nair',
    departmentName: 'Orthopedics',
    totalMinor: 400000,
    paidMinor: 150000,
    status: 'PARTIAL',
    dueDate: '2026-12-12T00:00:00.000Z',
    createdAt: '2026-12-05T08:00:00.000Z',
    payments: [
      {
        method: 'CARD',
        amountMinor: 150000,
        referenceId: 'TXN-1002',
        paidAt: '2026-12-05T10:00:00.000Z',
        recordedByName: 'Billing Desk',
      },
    ],
  },
  {
    _id: 'inv-3',
    invoiceNumber: 'INV-05003',
    patientName: 'Rohan Verma',
    departmentName: 'Neurology',
    totalMinor: 120000,
    paidMinor: 0,
    status: 'UNPAID',
    dueDate: '2026-12-01T00:00:00.000Z',
    createdAt: '2026-11-20T08:00:00.000Z',
    payments: [],
  },
  {
    _id: 'inv-4',
    invoiceNumber: 'INV-05004',
    patientName: 'Meera Iyer',
    departmentName: 'General',
    totalMinor: 80000,
    paidMinor: 0,
    status: 'CANCELLED',
    dueDate: '2026-12-10T00:00:00.000Z',
    createdAt: '2026-11-15T08:00:00.000Z',
    payments: [],
  },
];

const sampleClaims: BillingClaimInput[] = [
  { status: 'SUBMITTED', claimedMinor: 100000, approvedMinor: 0 },
  { status: 'APPROVED', claimedMinor: 150000, approvedMinor: 150000 },
];

test('calculateInvoiceTotals computes multiple line items with fixed discount and tax', () => {
  const result = calculateInvoiceTotals(
    [
      {
        category: 'CONSULTATION',
        description: 'OPD Visit',
        qty: 1,
        unitPriceMinor: 100000,
      },
      {
        category: 'LAB',
        description: 'CBC',
        qty: 2,
        unitPriceMinor: 25000,
      },
      {
        category: 'EMERGENCY',
        description: 'ER Triage',
        qty: 1,
        unitPriceMinor: 50000,
      },
    ],
    'FIXED',
    20000,
    5
  );

  assert.equal(result.subtotalMinor, 200000);
  assert.equal(result.discountMinor, 20000);
  assert.equal(result.taxMinor, 9000);
  assert.equal(result.totalMinor, 189000);
});

test('calculateInvoiceTotals computes percentage discount and caps at subtotal', () => {
  const result = calculateInvoiceTotals(
    [
      {
        category: 'PROCEDURE',
        description: 'Minor Surgery',
        qty: 1,
        unitPriceMinor: 100000,
      },
    ],
    'PERCENT',
    10,
    10
  );

  assert.equal(result.subtotalMinor, 100000);
  assert.equal(result.discountMinor, 10000);
  assert.equal(result.taxMinor, 9000);
  assert.equal(result.totalMinor, 99000);
});

test('computeBillingOverview excludes CANCELLED invoices from revenue and outstanding dues', () => {
  const result = computeBillingOverview(sampleInvoices, sampleClaims, fixedNow);

  assert.equal(result.kpis.totalRevenueMinor, 400000);
  assert.equal(result.kpis.outstandingAmountMinor, 370000);

  const byLabel = new Map(
    result.charts.paymentStatusOverview.map((status) => [
      status.label,
      status.count,
    ])
  );

  assert.equal(byLabel.get('Cancelled'), 1);
  assert.equal(byLabel.get('Overdue'), 1);
});

test('filterAndPaginateTransactions filters by search, method, and status', () => {
  const result = computeBillingOverview(sampleInvoices, sampleClaims, fixedNow);

  const upiOnly = filterAndPaginateTransactions(result.transactions, {
    method: 'UPI',
  });

  assert.equal(upiOnly.total, 1);
  assert.equal(upiOnly.items[0].transactionId, 'TXN-1001');

  const searchPriya = filterAndPaginateTransactions(result.transactions, {
    search: 'Priya',
  });

  assert.equal(searchPriya.total, 1);
  assert.equal(searchPriya.items[0].invoiceNumber, 'INV-05002');

  // Include a refunded transaction so the status filter has a matching entry.
  const transactionsWithRefund = [
    ...result.transactions,
    {
      transactionId: 'TXN-1004',
      patientName: 'Rohan Verma',
      invoiceNumber: 'INV-05003',
      paymentMethod: 'CARD',
      amountMinor: 25000,
      paymentDate: '2026-12-08T10:00:00.000Z',
      status: 'REFUNDED' as const,
    },
  ];

  const refundedOnly = filterAndPaginateTransactions(transactionsWithRefund, {
    status: 'REFUNDED',
  });

  assert.equal(refundedOnly.total, 1);
  assert.equal(refundedOnly.items[0].transactionId, 'TXN-1004');
});

test('canTransitionClaimStatus enforces valid claim lifecycle transitions', () => {
  assert.equal(canTransitionClaimStatus('DRAFT', 'SUBMITTED'), true);
  assert.equal(canTransitionClaimStatus('SUBMITTED', 'PARTIALLY_APPROVED'), true);
  assert.equal(canTransitionClaimStatus('PARTIALLY_APPROVED', 'SETTLED'), true);
  assert.equal(canTransitionClaimStatus('SETTLED', 'APPROVED'), false);
  assert.equal(canTransitionClaimStatus('REJECTED', 'SETTLED'), false);
});

test('validateClaimDocument enforces allowed MIME types and 5MB limit', () => {
  assert.equal(validateClaimDocument('application/pdf', 1024).valid, true);
  assert.equal(validateClaimDocument('image/png', 2 * 1024 * 1024).valid, true);
  assert.equal(validateClaimDocument('application/x-msdownload', 1024).valid, false);
  assert.equal(validateClaimDocument('application/pdf', 6 * 1024 * 1024).valid, false);
});

test('computeClaimsDashboardMetrics aggregates claim counts and settlement amounts', () => {
  const metrics = computeClaimsDashboardMetrics([
    { status: 'DRAFT', claimedMinor: 10000, approvedMinor: 0 },
    { status: 'SUBMITTED', claimedMinor: 50000, approvedMinor: 0 },
    { status: 'APPROVED', claimedMinor: 100000, approvedMinor: 80000, settledMinor: 0 },
    { status: 'SETTLED', claimedMinor: 200000, approvedMinor: 180000, settledMinor: 180000 },
  ]);

  assert.equal(metrics.totalClaims, 4);
  assert.equal(metrics.draftClaims, 1);
  assert.equal(metrics.submittedClaims, 1);
  assert.equal(metrics.approvedClaims, 2);
  assert.equal(metrics.pendingSettlementMinor, 80000);
  assert.equal(metrics.totalSettledMinor, 180000);
});

test('canTransitionInvoiceStatus enforces valid lifecycle transitions', () => {
  assert.equal(canTransitionInvoiceStatus('DRAFT', 'UNPAID'), true);
  assert.equal(canTransitionInvoiceStatus('DRAFT', 'CANCELLED'), true);
  assert.equal(canTransitionInvoiceStatus('UNPAID', 'PAID'), true);
  assert.equal(canTransitionInvoiceStatus('PAID', 'CANCELLED'), false);
  assert.equal(canTransitionInvoiceStatus('CANCELLED', 'UNPAID'), false);
});

test('isInvoiceOverdue detects past-due unpaid/partial invoices', () => {
  const now = new Date('2026-12-09T10:00:00.000Z');

  assert.equal(
    isInvoiceOverdue('UNPAID', '2026-12-01T00:00:00.000Z', 100000, 0, now),
    true
  );
  assert.equal(
    isInvoiceOverdue('PAID', '2026-12-01T00:00:00.000Z', 100000, 100000, now),
    false
  );
  assert.equal(
    isInvoiceOverdue('DRAFT', '2026-12-01T00:00:00.000Z', 100000, 0, now),
    false
  );
});

test('generateInvoicePdfBuffer produces a valid PDF 1.4 document', () => {
  const buf = generateInvoicePdfBuffer({
    invoiceNumber: 'INV-05001',
    status: 'UNPAID',
    departmentName: 'Cardiology',
    invoiceDate: '2026-12-09T08:00:00.000Z',
    dueDate: '2026-12-16T08:00:00.000Z',
    patientName: 'Aarav Sharma',
    patientMrn: 'MRN-1001',
    items: [
      {
        category: 'CONSULTATION',
        description: 'OPD Visit',
        qty: 1,
        unitPriceMinor: 100000,
        totalMinor: 100000,
      },
    ],
    subtotalMinor: 100000,
    discountMinor: 0,
    taxMinor: 5000,
    totalMinor: 105000,
    paidMinor: 0,
  });

  const text = buf.toString('utf8');
  assert.equal(text.startsWith('%PDF-1.4'), true);
  assert.equal(text.includes('INV-05001'), true);
  assert.equal(text.includes('%%EOF'), true);
});

test('computeFinancialAnalytics calculates period revenue, departments, categories, and outstanding', () => {
  const analytics = computeFinancialAnalytics(
    [
      {
        _id: 'inv-a',
        invoiceNumber: 'INV-05001',
        patientName: 'Aarav Sharma',
        departmentName: 'Cardiology',
        totalMinor: 200000,
        paidMinor: 150000,
        status: 'PARTIAL',
        dueDate: '2026-12-01T00:00:00.000Z',
        createdAt: '2026-12-09T08:00:00.000Z',
        items: [
          { category: 'CONSULTATION', totalMinor: 100000 },
          { category: 'LAB', totalMinor: 100000 },
        ],
        payments: [
          {
            method: 'UPI',
            amountMinor: 150000,
            referenceId: 'TXN-1',
            paidAt: '2026-12-09T09:00:00.000Z',
            recordedByName: 'Desk',
          },
        ],
      },
    ],
    [{ status: 'APPROVED', claimedMinor: 100000, approvedMinor: 80000, settledMinor: 0 }],
    { now: new Date('2026-12-09T10:00:00.000Z') }
  );

  assert.equal(analytics.kpis.totalRevenueMinor, 150000);
  assert.equal(analytics.kpis.dailyRevenueMinor, 150000);
  assert.equal(analytics.kpis.totalOutstandingMinor, 50000);
  assert.equal(analytics.kpis.overdueInvoicesCount, 1);
  assert.equal(analytics.departmentRevenue[0].department, 'Cardiology');
  assert.equal(analytics.categoryRevenue.length, 2);
  assert.equal(analytics.paymentMethods[0].method, 'UPI');
  assert.equal(analytics.patientOutstanding[0].outstandingMinor, 50000);
});

test('generateFinancialReportCsv formats CSV with headers and totals', () => {
  const analytics = computeFinancialAnalytics([], []);
  const csv = generateFinancialReportCsv(analytics, '2026-12-01 to 2026-12-09');

  assert.equal(csv.includes('MedCore HMS - Financial Analytics Report'), true);
  assert.equal(csv.includes('2026-12-01 to 2026-12-09'), true);
  assert.equal(csv.includes('Total Revenue'), true);
});