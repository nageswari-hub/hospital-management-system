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

import {
  canTransitionClaimStatus,
  computeClaimsDashboardMetrics,
  validateClaimDocument,
} from '../utils/billingMetrics.js';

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
  const m = computeClaimsDashboardMetrics([
    { status: 'DRAFT', claimedMinor: 10000, approvedMinor: 0 },
    { status: 'SUBMITTED', claimedMinor: 50000, approvedMinor: 0 },
    { status: 'APPROVED', claimedMinor: 100000, approvedMinor: 80000, settledMinor: 0 },
    { status: 'SETTLED', claimedMinor: 200000, approvedMinor: 180000, settledMinor: 180000 },
  ]);

  assert.equal(m.totalClaims, 4);
  assert.equal(m.draftClaims, 1);
  assert.equal(m.submittedClaims, 1);
  assert.equal(m.approvedClaims, 2);
  assert.equal(m.pendingSettlementMinor, 80000);
  assert.equal(m.totalSettledMinor, 180000);
});
