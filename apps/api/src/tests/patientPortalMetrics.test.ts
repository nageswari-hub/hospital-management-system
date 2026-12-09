import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePatientPortalSummary,
  computeProfileCompletion,
  validateProfilePhoto,
  isSlotAvailable,
  computeQueuePosition,
  buildMedicalTimeline,
  computeLabReportSummary,
} from '../utils/patientPortalMetrics.js';
import {
  generatePrescriptionPdfBuffer,
  generateLabReportPdfBuffer,
} from '../utils/invoicePdf.js';

test('computePatientPortalSummary computes KPIs and chronological activities', () => {
  const now = new Date('2026-12-09T10:00:00.000Z');
  const res = computePatientPortalSummary(
    {
      appointments: [
        {
          _id: 'a1',
          status: 'SCHEDULED',
          scheduledAt: '2026-12-10T10:00:00.000Z',
          visitType: 'OPD',
        },
        {
          _id: 'a2',
          status: 'COMPLETED',
          scheduledAt: '2026-12-01T10:00:00.000Z',
          visitType: 'FOLLOW_UP',
        },
      ],
      labOrders: [
        {
          _id: 'l1',
          testName: 'CBC',
          sampleStatus: 'PROCESSING',
          createdAt: '2026-12-08T10:00:00.000Z',
        },
        {
          _id: 'l2',
          testName: 'Lipid',
          sampleStatus: 'COMPLETED',
          createdAt: '2026-12-02T10:00:00.000Z',
        },
      ],
      prescriptions: [
        {
          _id: 'p1',
          rxNumber: 'RX-101',
          status: 'PENDING',
          createdAt: '2026-12-08T12:00:00.000Z',
        },
      ],
      invoices: [
        {
          _id: 'i1',
          invoiceNumber: 'INV-05001',
          totalMinor: 100000,
          paidMinor: 40000,
          status: 'PARTIAL',
          dueDate: '2026-12-15T00:00:00.000Z',
          payments: [
            {
              amountMinor: 40000,
              paidAt: '2026-12-09T09:00:00.000Z',
              referenceId: 'TXN-1',
            },
          ],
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

test('buildMedicalTimeline merges and sorts consultations, labs, and prescriptions', () => {
  const timeline = buildMedicalTimeline(
    [
      {
        _id: 'c1',
        diagnosis: 'Hypertension',
        notes: 'Monitor BP',
        createdAt: '2026-12-09T10:00:00.000Z',
      },
    ],
    [
      {
        _id: 'l1',
        testName: 'Lipid Profile',
        sampleStatus: 'COMPLETED',
        createdAt: '2026-12-08T10:00:00.000Z',
      },
    ],
    [
      {
        _id: 'p1',
        rxNumber: 'RX-201',
        status: 'DISPENSED',
        createdAt: '2026-12-09T11:00:00.000Z',
      },
    ]
  );

  assert.equal(timeline.length, 3);
  assert.equal(timeline[0].type, 'PRESCRIPTION');
  assert.equal(timeline[1].type, 'CONSULTATION');
  assert.equal(timeline[2].type, 'LAB');
});

test('computeQueuePosition calculates serving token, patients ahead, and wait time', () => {
  const queue = [
    {
      _id: 'a1',
      tokenNumber: 'OPD-001',
      status: 'IN_CONSULTATION',
      scheduledAt: '2026-12-09T09:00:00.000Z',
    },
    {
      _id: 'a2',
      tokenNumber: 'OPD-002',
      status: 'CHECKED_IN',
      scheduledAt: '2026-12-09T09:15:00.000Z',
    },
    {
      _id: 'a3',
      tokenNumber: 'OPD-003',
      status: 'SCHEDULED',
      scheduledAt: '2026-12-09T09:30:00.000Z',
    },
  ];

  const pos = computeQueuePosition(queue, 'a3', 10);

  assert.equal(pos.currentlyServingToken, 'OPD-001');
  assert.equal(pos.patientsAhead, 2);
  assert.equal(pos.estimatedWaitMinutes, 20);
  assert.equal(pos.totalInQueue, 3);
});

test('computeProfileCompletion calculates percentage and missing fields', () => {
  const res = computeProfileCompletion({
    fullName: 'Arjun Reddy',
    phone: '9876543210',
    email: '',
    address: 'Hyderabad',
    bloodGroup: 'O+',
  });

  assert.equal(res.percentage, 57);
  assert.equal(res.missingFields.includes('Email Address'), true);
  assert.equal(res.missingFields.includes('Emergency Contact'), true);
});

test('validateProfilePhoto enforces allowed image types and 2MB limit', () => {
  assert.equal(validateProfilePhoto('image/png', 1024).valid, true);
  assert.equal(validateProfilePhoto('application/pdf', 1024).valid, false);
  assert.equal(validateProfilePhoto('image/jpeg', 3 * 1024 * 1024).valid, false);
});

test('isSlotAvailable prevents double booking and ignores cancelled appointments', () => {
  const existing = [
    {
      doctorId: 'doc-1',
      scheduledAt: '2026-12-10T10:00:00.000Z',
      slotLabel: '10:00 AM',
      status: 'SCHEDULED',
    },
    {
      doctorId: 'doc-1',
      scheduledAt: '2026-12-10T11:00:00.000Z',
      slotLabel: '11:00 AM',
      status: 'CANCELLED',
    },
  ];

  assert.equal(
    isSlotAvailable(existing, 'doc-1', '2026-12-10T00:00:00.000Z', '10:00 AM'),
    false
  );
  assert.equal(
    isSlotAvailable(existing, 'doc-1', '2026-12-10T00:00:00.000Z', '11:00 AM'),
    true
  );
  assert.equal(
    isSlotAvailable(existing, 'doc-2', '2026-12-10T00:00:00.000Z', '10:00 AM'),
    true
  );
});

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

test('generatePrescriptionPdfBuffer produces a valid PDF 1.4 prescription', () => {
  const buf = generatePrescriptionPdfBuffer({
    rxNumber: 'RX-5001',
    patientName: 'Arjun Reddy',
    patientMrn: 'MRN-1001',
    doctorName: 'Meera Nair',
    status: 'PENDING',
    issuedDate: '2026-12-09T10:00:00.000Z',
    items: [
      {
        medicineName: 'Atorvastatin 10mg',
        dosage: '1 tab',
        frequency: 'Once daily',
        durationDays: 30,
        quantity: 30,
      },
    ],
  });

  const text = buf.toString('utf8');

  assert.equal(text.startsWith('%PDF-1.4'), true);
  assert.equal(text.includes('RX-5001'), true);
  assert.equal(text.includes('%%EOF'), true);
});