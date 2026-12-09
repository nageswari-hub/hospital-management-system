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
    payments?: Array<{ amountMinor: number; paidAt: string | Date; referenceId: string }>;
  }>;
}

export function computePatientPortalSummary(data: PortalSummaryInput, now: Date = new Date()) {
  const upcomingAppointments = data.appointments.filter(
    (a) =>
      (a.status === 'SCHEDULED' || a.status === 'CHECKED_IN' || a.status === 'IN_CONSULTATION') &&
      new Date(a.scheduledAt) >= new Date(now.getTime() - 86400_000)
  );
  const totalConsultations = data.appointments.filter((a) => a.status === 'COMPLETED').length;
  const pendingLabReports = data.labOrders.filter((l) => l.sampleStatus !== 'COMPLETED').length;
  const activePrescriptions = data.prescriptions.filter((p) => p.status === 'PENDING').length;

  const unpaidInvoices = data.invoices.filter(
    (i) => i.status !== 'PAID' && i.status !== 'CANCELLED' && i.status !== 'REFUNDED' && i.totalMinor - i.paidMinor > 0
  );
  const outstandingBalanceMinor = unpaidInvoices.reduce((s, i) => s + Math.max(0, i.totalMinor - i.paidMinor), 0);

  const activities: Array<{ id: string; type: string; title: string; date: string }> = [];
  for (const a of data.appointments.slice(0, 5)) {
    activities.push({
      id: `appt-${a._id}`,
      type: 'APPOINTMENT',
      title: `${a.visitType ?? 'OPD'} Appointment (${a.status})`,
      date: new Date(a.scheduledAt).toISOString(),
    });
  }
  for (const l of data.labOrders.slice(0, 5)) {
    activities.push({
      id: `lab-${l._id}`,
      type: 'LAB',
      title: `Lab Order: ${l.testName} (${l.sampleStatus})`,
      date: new Date(l.createdAt).toISOString(),
    });
  }
  for (const p of data.prescriptions.slice(0, 5)) {
    activities.push({
      id: `rx-${p._id}`,
      type: 'PRESCRIPTION',
      title: `Prescription ${p.rxNumber} (${p.status})`,
      date: new Date(p.createdAt).toISOString(),
    });
  }
  for (const inv of data.invoices) {
    for (const pay of inv.payments ?? []) {
      activities.push({
        id: `pay-${pay.referenceId}`,
        type: 'PAYMENT',
        title: `Payment ${pay.referenceId} on ${inv.invoiceNumber}`,
        date: new Date(pay.paidAt).toISOString(),
      });
    }
  }
  activities.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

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

export function computeProfileCompletion(patient: {
  fullName?: string;
  phone?: string;
  email?: string;
  address?: string;
  bloodGroup?: string;
  emergencyContact?: { name?: string; phone?: string };
  insurance?: { provider?: string; policyNumber?: string };
}) {
  const checks: Array<{ key: string; label: string; ok: boolean }> = [
    { key: 'fullName', label: 'Full Name', ok: Boolean(patient.fullName?.trim()) },
    { key: 'phone', label: 'Phone Number', ok: Boolean(patient.phone?.trim()) },
    { key: 'email', label: 'Email Address', ok: Boolean(patient.email?.trim()) },
    { key: 'address', label: 'Address', ok: Boolean(patient.address?.trim()) },
    { key: 'bloodGroup', label: 'Blood Group', ok: Boolean(patient.bloodGroup?.trim()) },
    {
      key: 'emergencyContact',
      label: 'Emergency Contact',
      ok: Boolean(patient.emergencyContact?.name?.trim() && patient.emergencyContact?.phone?.trim()),
    },
    {
      key: 'insurance',
      label: 'Insurance Details',
      ok: Boolean(patient.insurance?.provider?.trim() && patient.insurance?.policyNumber?.trim()),
    },
  ];

  const completed = checks.filter((c) => c.ok).length;
  const percentage = Math.round((completed / checks.length) * 100);
  const missingFields = checks.filter((c) => !c.ok).map((c) => c.label);
  return { percentage, missingFields };
}

const ALLOWED_PHOTO_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

export function validateProfilePhoto(mimeType: string, sizeBytes: number): { valid: boolean; reason?: string } {
  if (!ALLOWED_PHOTO_TYPES.has(mimeType)) {
    return { valid: false, reason: 'Unsupported image format. Allowed: PNG, JPEG, WEBP' };
  }
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_PHOTO_BYTES) {
    return { valid: false, reason: 'Photo size must be between 1 byte and 2 MB' };
  }
  return { valid: true };
}
