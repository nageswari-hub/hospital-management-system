import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBillingOverview,
  filterAndPaginateTransactions,
  type BillingClaimInput,
  type BillingInvoiceInput,
} from '../utils/billingMetrics.js';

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
    dueDate: '2026-12-01T00:00:00.000Z', // Overdue
    createdAt: '2026-11-20T08:00:00.000Z',
    payments: [],
  },
  {
    _id: 'inv-4',
    invoiceNumber: 'INV-05004',
    patientName: 'Meera Iyer',
    departmentName: 'General',
    totalMinor: 80000,
    paidMinor: 80000,
    status: 'REFUNDED',
    dueDate: '2026-12-10T00:00:00.000Z',
    createdAt: '2026-11-15T08:00:00.000Z',
    payments: [
      {
        method: 'CASH',
        amountMinor: 80000,
        referenceId: 'TXN-1004',
        paidAt: '2026-11-15T09:00:00.000Z',
        recordedByName: 'Billing Desk',
      },
    ],
  },
];

const sampleClaims: BillingClaimInput[] = [
  { status: 'SUBMITTED', claimedMinor: 100000, approvedMinor: 0 },
  { status: 'UNDER_REVIEW', claimedMinor: 200000, approvedMinor: 0 },
  { status: 'APPROVED', claimedMinor: 150000, approvedMinor: 150000 },
  { status: 'SETTLED', claimedMinor: 300000, approvedMinor: 300000 },
];

test('computeBillingOverview calculates KPIs accurately', () => {
  const result = computeBillingOverview(sampleInvoices, sampleClaims, fixedNow);

  assert.equal(result.kpis.totalRevenueMinor, 400000);
  assert.equal(result.kpis.todayRevenueMinor, 250000);
  assert.equal(result.kpis.monthlyRevenueMinor, 400000);
  assert.equal(result.kpis.paidInvoicesCount, 1);
  assert.equal(result.kpis.pendingPaymentsCount, 2);
  assert.equal(result.kpis.pendingPaymentsMinor, 370000);
  assert.equal(result.kpis.outstandingAmountMinor, 370000);
  assert.equal(result.kpis.insuranceClaimsPending, 2);
  assert.equal(result.kpis.insuranceClaimsApproved, 2);
});

test('computeBillingOverview categorizes payment status overview including Overdue and Cancelled', () => {
  const result = computeBillingOverview(sampleInvoices, sampleClaims, fixedNow);
  const byLabel = new Map(result.charts.paymentStatusOverview.map((s) => [s.label, s.count]));

  assert.equal(byLabel.get('Paid'), 1);
  assert.equal(byLabel.get('Partially Paid'), 1);
  assert.equal(byLabel.get('Pending'), 0);
  assert.equal(byLabel.get('Overdue'), 1);
  assert.equal(byLabel.get('Cancelled'), 1);
});

test('filterAndPaginateTransactions filters by search, method, and status', () => {
  const result = computeBillingOverview(sampleInvoices, sampleClaims, fixedNow);

  const upiOnly = filterAndPaginateTransactions(result.transactions, { method: 'UPI' });
  assert.equal(upiOnly.total, 1);
  assert.equal(upiOnly.items[0].transactionId, 'TXN-1001');

  const searchPriya = filterAndPaginateTransactions(result.transactions, { search: 'Priya' });
  assert.equal(searchPriya.total, 1);
  assert.equal(searchPriya.items[0].invoiceNumber, 'INV-05002');

  const refundedOnly = filterAndPaginateTransactions(result.transactions, { status: 'REFUNDED' });
  assert.equal(refundedOnly.total, 1);
  assert.equal(refundedOnly.items[0].transactionId, 'TXN-1004');
});

import { validatePaymentAmount, validateRefundAmount } from '../utils/billingMetrics.js';
import { generateReceiptPdfBuffer } from '../utils/invoicePdf.js';

test('validatePaymentAmount enforces positive amount and balance cap', () => {
  assert.equal(validatePaymentAmount(100000, 50000).valid, true);
  assert.equal(validatePaymentAmount(100000, 100000).valid, true);
  assert.equal(validatePaymentAmount(100000, 0).valid, false);
  assert.equal(validatePaymentAmount(100000, 150000).valid, false);
  assert.equal(validatePaymentAmount(0, 1000).valid, false);
});

test('validateRefundAmount enforces refundable balance cap', () => {
  assert.equal(validateRefundAmount(100000, 0, 50000).valid, true);
  assert.equal(validateRefundAmount(100000, 50000, 50000).valid, true);
  assert.equal(validateRefundAmount(100000, 50000, 60000).valid, false);
  assert.equal(validateRefundAmount(100000, 0, 0).valid, false);
});

test('generateReceiptPdfBuffer produces a valid PDF 1.4 receipt', () => {
  const buf = generateReceiptPdfBuffer({
    receiptNumber: 'RCP-1001',
    referenceId: 'TXN-1001',
    invoiceNumber: 'INV-05001',
    patientName: 'Aarav Sharma',
    patientMrn: 'MRN-1001',
    method: 'UPI',
    amountMinor: 50000,
    paidAt: '2026-12-09T10:00:00.000Z',
    recordedByName: 'Billing Desk',
  });
  const text = buf.toString('utf8');
  assert.equal(text.startsWith('%PDF-1.4'), true);
  assert.equal(text.includes('RCP-1001'), true);
  assert.equal(text.includes('%%EOF'), true);
});

import { computeFinancialAnalytics, generateFinancialReportCsv } from '../utils/billingMetrics.js';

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
