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

import { buildMedicalTimeline } from '../utils/patientPortalMetrics.js';

test('buildMedicalTimeline merges and sorts consultations, labs, and prescriptions', () => {
  const timeline = buildMedicalTimeline(
    [{ _id: 'c1', diagnosis: 'Hypertension', notes: 'Monitor BP', createdAt: '2026-12-09T10:00:00.000Z' }],
    [{ _id: 'l1', testName: 'Lipid Profile', sampleStatus: 'COMPLETED', createdAt: '2026-12-08T10:00:00.000Z' }],
    [{ _id: 'p1', rxNumber: 'RX-201', status: 'DISPENSED', createdAt: '2026-12-09T11:00:00.000Z' }]
  );

  assert.equal(timeline.length, 3);
  assert.equal(timeline[0].type, 'PRESCRIPTION');
  assert.equal(timeline[1].type, 'CONSULTATION');
  assert.equal(timeline[2].type, 'LAB');
});
