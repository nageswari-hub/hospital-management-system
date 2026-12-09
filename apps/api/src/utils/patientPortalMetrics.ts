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

export function computeQueuePosition(
  doctorAppointments: Array<{ _id: string; tokenNumber: string; status: string; scheduledAt: string | Date }>,
  targetApptId: string,
  avgMinutesPerPatient = 12
) {
  const active = doctorAppointments
    .filter((a) => a.status === 'SCHEDULED' || a.status === 'CHECKED_IN' || a.status === 'IN_CONSULTATION')
    .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime());

  const serving = active.find((a) => a.status === 'IN_CONSULTATION') ?? active.find((a) => a.status === 'CHECKED_IN') ?? null;
  const idx = active.findIndex((a) => String(a._id) === String(targetApptId));
  const patientsAhead = idx > 0 ? idx : 0;
  const estimatedWaitMinutes = patientsAhead * avgMinutesPerPatient;

  return {
    currentlyServingToken: serving?.tokenNumber ?? null,
    patientsAhead,
    estimatedWaitMinutes,
    totalInQueue: active.length,
  };
}
