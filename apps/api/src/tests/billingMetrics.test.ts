import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateInvoiceTotals,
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
  const result = computeBillingOverview(
    sampleInvoices,
    sampleClaims,
    fixedNow
  );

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

test('filterAndPaginateTransactions filters by search and method', () => {
  const result = computeBillingOverview(
    sampleInvoices,
    sampleClaims,
    fixedNow
  );

  const upiOnly = filterAndPaginateTransactions(result.transactions, {
    method: 'UPI',
  });

  assert.equal(upiOnly.total, 1);
  assert.equal(upiOnly.items[0].transactionId, 'TXN-1001');
});