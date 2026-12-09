import test from 'node:test';
import assert from 'node:assert/strict';
import { computePatientPortalSummary } from '../utils/patientPortalMetrics.js';

test('computePatientPortalSummary computes KPIs and chronological activities', () => {
  const now = new Date('2026-12-09T10:00:00.000Z');
  const res = computePatientPortalSummary(
    {
      appointments: [
        { _id: 'a1', status: 'SCHEDULED', scheduledAt: '2026-12-10T10:00:00.000Z', visitType: 'OPD' },
        { _id: 'a2', status: 'COMPLETED', scheduledAt: '2026-12-01T10:00:00.000Z', visitType: 'FOLLOW_UP' },
      ],
      labOrders: [
        { _id: 'l1', testName: 'CBC', sampleStatus: 'PROCESSING', createdAt: '2026-12-08T10:00:00.000Z' },
        { _id: 'l2', testName: 'Lipid', sampleStatus: 'COMPLETED', createdAt: '2026-12-02T10:00:00.000Z' },
      ],
      prescriptions: [{ _id: 'p1', rxNumber: 'RX-101', status: 'PENDING', createdAt: '2026-12-08T12:00:00.000Z' }],
      invoices: [
        {
          _id: 'i1',
          invoiceNumber: 'INV-05001',
          totalMinor: 100000,
          paidMinor: 40000,
          status: 'PARTIAL',
          dueDate: '2026-12-15T00:00:00.000Z',
          payments: [{ amountMinor: 40000, paidAt: '2026-12-09T09:00:00.000Z', referenceId: 'TXN-1' }],
        },
      ],
    },
    now
  );

  assert.equal(res.kpis.upcomingAppointmentsCount, 1);
  assert.equal(res.kpis.totalConsultations, 1);
  assert.equal(res.kpis.pendingLabReports, 1);
  assert.equal(res.kpis.activePrescriptions, 1);
  assert.equal(res.kpis.pendingPaymentsCount, 1);
  assert.equal(res.kpis.outstandingBalanceMinor, 60000);
  assert.equal(res.activities.length, 6);
  assert.equal(res.activities[0].type, 'APPOINTMENT');
});

import { isSlotAvailable } from '../utils/patientPortalMetrics.js';

test('isSlotAvailable prevents double booking and ignores cancelled appointments', () => {
  const existing = [
    { doctorId: 'doc-1', scheduledAt: '2026-12-10T10:00:00.000Z', slotLabel: '10:00 AM', status: 'SCHEDULED' },
    { doctorId: 'doc-1', scheduledAt: '2026-12-10T11:00:00.000Z', slotLabel: '11:00 AM', status: 'CANCELLED' },
  ];

  assert.equal(isSlotAvailable(existing, 'doc-1', '2026-12-10T00:00:00.000Z', '10:00 AM'), false);
  assert.equal(isSlotAvailable(existing, 'doc-1', '2026-12-10T00:00:00.000Z', '11:00 AM'), true);
  assert.equal(isSlotAvailable(existing, 'doc-2', '2026-12-10T00:00:00.000Z', '10:00 AM'), true);
});

import { computeLabReportSummary } from '../utils/patientPortalMetrics.js';
import { generateLabReportPdfBuffer } from '../utils/invoicePdf.js';

test('computeLabReportSummary counts statuses and critical flags', () => {
  const s = computeLabReportSummary([
    { sampleStatus: 'ORDERED', flag: 'PENDING' },
    { sampleStatus: 'COLLECTED', flag: 'PENDING' },
    { sampleStatus: 'PROCESSING', flag: 'PENDING' },
    { sampleStatus: 'COMPLETED', flag: 'CRITICAL' },
  ]);
  assert.equal(s.totalTests, 4);
  assert.equal(s.ordered, 1);
  assert.equal(s.collected, 1);
  assert.equal(s.processing, 1);
  assert.equal(s.completed, 1);
  assert.equal(s.criticalCount, 1);
});

test('generateLabReportPdfBuffer produces a valid PDF 1.4 lab report', () => {
  const buf = generateLabReportPdfBuffer({
    orderCode: 'LAB-1001',
    testName: 'CBC',
    category: 'HEMATOLOGY',
    patientName: 'Arjun Reddy',
    patientMrn: 'MRN-1001',
    doctorName: 'Meera Nair',
    resultValue: '13.8',
    unit: 'g/dL',
    referenceRange: '13.0 - 17.0',
    flag: 'NORMAL',
    reportDate: '2026-12-09T10:00:00.000Z',
  });
  const text = buf.toString('utf8');
  assert.equal(text.startsWith('%PDF-1.4'), true);
  assert.equal(text.includes('LAB-1001'), true);
  assert.equal(text.includes('%%EOF'), true);
});
