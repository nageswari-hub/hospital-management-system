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

export function isSlotAvailable(
  existingAppointments: Array<{ doctorId: string; scheduledAt: string | Date; slotLabel: string; status: string }>,
  doctorId: string,
  dateIso: string,
  slotLabel: string
): boolean {
  const targetDay = new Date(dateIso).toISOString().slice(0, 10);
  return !existingAppointments.some((a) => {
    if (a.status === 'CANCELLED') return false;
    const apptDay = new Date(a.scheduledAt).toISOString().slice(0, 10);
    return String(a.doctorId) === String(doctorId) && apptDay === targetDay && a.slotLabel === slotLabel;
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

  for (const l of labOrders) {
    if (l.sampleStatus === 'ORDERED') ordered += 1;
    else if (l.sampleStatus === 'COLLECTED') collected += 1;
    else if (l.sampleStatus === 'PROCESSING') processing += 1;
    else if (l.sampleStatus === 'COMPLETED') completed += 1;
    if (l.flag === 'CRITICAL') criticalCount += 1;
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
