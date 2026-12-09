export interface PortalSummaryInput {
  appointments: Array<{
    _id: string;
    status: string;
    scheduledAt: string | Date;
    reason?: string;
    visitType?: string;
  }>;
  labOrders: Array<{
    _id: string;
    testName: string;
    sampleStatus: string;
    createdAt: string | Date;
  }>;
  prescriptions: Array<{
    _id: string;
    rxNumber: string;
    status: string;
    createdAt: string | Date;
  }>;
  invoices: Array<{
    _id: string;
    invoiceNumber: string;
    totalMinor: number;
    paidMinor: number;
    status: string;
    dueDate: string | Date;
    payments?: Array<{
      amountMinor: number;
      paidAt: string | Date;
      referenceId: string;
    }>;
  }>;
}

export function computePatientPortalSummary(
  data: PortalSummaryInput,
  now: Date = new Date()
) {
  const upcomingAppointments = data.appointments.filter(
    (appointment) =>
      (appointment.status === 'SCHEDULED' ||
        appointment.status === 'CHECKED_IN' ||
        appointment.status === 'IN_CONSULTATION') &&
      new Date(appointment.scheduledAt) >= new Date(now.getTime() - 86400_000)
  );

  const totalConsultations = data.appointments.filter(
    (appointment) => appointment.status === 'COMPLETED'
  ).length;

  const pendingLabReports = data.labOrders.filter(
    (labOrder) => labOrder.sampleStatus !== 'COMPLETED'
  ).length;

  const activePrescriptions = data.prescriptions.filter(
    (prescription) => prescription.status === 'PENDING'
  ).length;

  const unpaidInvoices = data.invoices.filter(
    (invoice) =>
      invoice.status !== 'PAID' &&
      invoice.status !== 'CANCELLED' &&
      invoice.status !== 'REFUNDED' &&
      invoice.totalMinor - invoice.paidMinor > 0
  );

  const outstandingBalanceMinor = unpaidInvoices.reduce(
    (sum, invoice) =>
      sum + Math.max(0, invoice.totalMinor - invoice.paidMinor),
    0
  );

  const activities: Array<{
    id: string;
    type: string;
    title: string;
    date: string;
  }> = [];

  for (const appointment of data.appointments.slice(0, 5)) {
    activities.push({
      id: `appt-${appointment._id}`,
      type: 'APPOINTMENT',
      title: `${appointment.visitType ?? 'OPD'} Appointment (${appointment.status})`,
      date: new Date(appointment.scheduledAt).toISOString(),
    });
  }

  for (const labOrder of data.labOrders.slice(0, 5)) {
    activities.push({
      id: `lab-${labOrder._id}`,
      type: 'LAB',
      title: `Lab Order: ${labOrder.testName} (${labOrder.sampleStatus})`,
      date: new Date(labOrder.createdAt).toISOString(),
    });
  }

  for (const prescription of data.prescriptions.slice(0, 5)) {
    activities.push({
      id: `rx-${prescription._id}`,
      type: 'PRESCRIPTION',
      title: `Prescription ${prescription.rxNumber} (${prescription.status})`,
      date: new Date(prescription.createdAt).toISOString(),
    });
  }

  for (const invoice of data.invoices) {
    for (const payment of invoice.payments ?? []) {
      activities.push({
        id: `pay-${payment.referenceId}`,
        type: 'PAYMENT',
        title: `Payment ${payment.referenceId} on ${invoice.invoiceNumber}`,
        date: new Date(payment.paidAt).toISOString(),
      });
    }
  }

  activities.sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );

  return {
    kpis: {
      upcomingAppointmentsCount: upcomingAppointments.length,
      totalConsultations,
      pendingLabReports,
      activePrescriptions,
      pendingPaymentsCount: unpaidInvoices.length,
      outstandingBalanceMinor,
    },
    upcomingAppointments,
    activities: activities.slice(0, 8),
  };
}

export function buildMedicalTimeline(
  consultations: Array<{
    _id: string;
    diagnosis?: string;
    notes?: string;
    createdAt: string | Date;
  }>,
  labOrders: Array<{
    _id: string;
    testName: string;
    sampleStatus: string;
    createdAt: string | Date;
  }>,
  prescriptions: Array<{
    _id: string;
    rxNumber: string;
    status: string;
    createdAt: string | Date;
  }>
) {
  const events: Array<{
    id: string;
    type: 'CONSULTATION' | 'LAB' | 'PRESCRIPTION';
    title: string;
    detail: string;
    date: string;
  }> = [];

  for (const consultation of consultations) {
    events.push({
      id: `con-${consultation._id}`,
      type: 'CONSULTATION',
      title: consultation.diagnosis || 'Clinical Consultation',
      detail: consultation.notes || 'Consultation recorded',
      date: new Date(consultation.createdAt).toISOString(),
    });
  }

  for (const labOrder of labOrders) {
    events.push({
      id: `lab-${labOrder._id}`,
      type: 'LAB',
      title: `Lab: ${labOrder.testName}`,
      detail: `Status: ${labOrder.sampleStatus}`,
      date: new Date(labOrder.createdAt).toISOString(),
    });
  }

  for (const prescription of prescriptions) {
    events.push({
      id: `rx-${prescription._id}`,
      type: 'PRESCRIPTION',
      title: `Prescription ${prescription.rxNumber}`,
      detail: `Status: ${prescription.status}`,
      date: new Date(prescription.createdAt).toISOString(),
    });
  }

  return events.sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );
}

export function computeQueuePosition(
  doctorAppointments: Array<{
    _id: string;
    tokenNumber: string;
    status: string;
    scheduledAt: string | Date;
  }>,
  targetApptId: string,
  avgMinutesPerPatient = 12
) {
  const active = doctorAppointments
    .filter(
      (appointment) =>
        appointment.status === 'SCHEDULED' ||
        appointment.status === 'CHECKED_IN' ||
        appointment.status === 'IN_CONSULTATION'
    )
    .sort(
      (a, b) =>
        new Date(a.scheduledAt).getTime() -
        new Date(b.scheduledAt).getTime()
    );

  const serving =
    active.find((appointment) => appointment.status === 'IN_CONSULTATION') ??
    active.find((appointment) => appointment.status === 'CHECKED_IN') ??
    null;

  const index = active.findIndex(
    (appointment) => String(appointment._id) === String(targetApptId)
  );
  const patientsAhead = index > 0 ? index : 0;
  const estimatedWaitMinutes = patientsAhead * avgMinutesPerPatient;

  return {
    currentlyServingToken: serving?.tokenNumber ?? null,
    patientsAhead,
    estimatedWaitMinutes,
    totalInQueue: active.length,
  };
}

export function computeProfileCompletion(patient: {
  fullName?: string;
  phone?: string;
  email?: string;
  address?: string;
  bloodGroup?: string;
  emergencyContact?: {
    name?: string;
    phone?: string;
  };
  insurance?: {
    provider?: string;
    policyNumber?: string;
  };
}) {
  const checks: Array<{ key: string; label: string; ok: boolean }> = [
    {
      key: 'fullName',
      label: 'Full Name',
      ok: Boolean(patient.fullName?.trim()),
    },
    {
      key: 'phone',
      label: 'Phone Number',
      ok: Boolean(patient.phone?.trim()),
    },
    {
      key: 'email',
      label: 'Email Address',
      ok: Boolean(patient.email?.trim()),
    },
    {
      key: 'address',
      label: 'Address',
      ok: Boolean(patient.address?.trim()),
    },
    {
      key: 'bloodGroup',
      label: 'Blood Group',
      ok: Boolean(patient.bloodGroup?.trim()),
    },
    {
      key: 'emergencyContact',
      label: 'Emergency Contact',
      ok: Boolean(
        patient.emergencyContact?.name?.trim() &&
          patient.emergencyContact?.phone?.trim()
      ),
    },
    {
      key: 'insurance',
      label: 'Insurance Details',
      ok: Boolean(
        patient.insurance?.provider?.trim() &&
          patient.insurance?.policyNumber?.trim()
      ),
    },
  ];

  const completed = checks.filter((check) => check.ok).length;
  const percentage = Math.round((completed / checks.length) * 100);
  const missingFields = checks
    .filter((check) => !check.ok)
    .map((check) => check.label);

  return { percentage, missingFields };
}

const ALLOWED_PHOTO_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
]);
const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

export function validateProfilePhoto(
  mimeType: string,
  sizeBytes: number
): { valid: boolean; reason?: string } {
  if (!ALLOWED_PHOTO_TYPES.has(mimeType)) {
    return {
      valid: false,
      reason: 'Unsupported image format. Allowed: PNG, JPEG, WEBP',
    };
  }

  if (
    !Number.isFinite(sizeBytes) ||
    sizeBytes <= 0 ||
    sizeBytes > MAX_PHOTO_BYTES
  ) {
    return {
      valid: false,
      reason: 'Photo size must be between 1 byte and 2 MB',
    };
  }

  return { valid: true };
}

export function isSlotAvailable(
  existingAppointments: Array<{
    doctorId: string;
    scheduledAt: string | Date;
    slotLabel: string;
    status: string;
  }>,
  doctorId: string,
  dateIso: string,
  slotLabel: string
): boolean {
  const targetDay = new Date(dateIso).toISOString().slice(0, 10);

  return !existingAppointments.some((appointment) => {
    if (appointment.status === 'CANCELLED') {
      return false;
    }

    const appointmentDay = new Date(appointment.scheduledAt)
      .toISOString()
      .slice(0, 10);

    return (
      String(appointment.doctorId) === String(doctorId) &&
      appointmentDay === targetDay &&
      appointment.slotLabel === slotLabel
    );
  });
}

export function computeLabReportSummary(
  labOrders: Array<{ sampleStatus: string; flag?: string }>
) {
  let ordered = 0;
  let collected = 0;
  let processing = 0;
  let completed = 0;
  let criticalCount = 0;

  for (const labOrder of labOrders) {
    if (labOrder.sampleStatus === 'ORDERED') ordered += 1;
    else if (labOrder.sampleStatus === 'COLLECTED') collected += 1;
    else if (labOrder.sampleStatus === 'PROCESSING') processing += 1;
    else if (labOrder.sampleStatus === 'COMPLETED') completed += 1;

    if (labOrder.flag === 'CRITICAL') criticalCount += 1;
  }

  return {
    totalTests: labOrders.length,
    ordered,
    collected,
    processing,
    completed,
    criticalCount,
  };
}