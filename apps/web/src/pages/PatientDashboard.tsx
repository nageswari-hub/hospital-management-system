import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Activity,
  Bell,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  FlaskConical,
  HeartPulse,
  Pill,
  Plus,
  Stethoscope,
  User,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { KpiCard } from '../components/KpiCard';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { PatientAppointmentsPanel } from '../components/PatientAppointmentsPanel';
import { PatientLabReportsPanel } from '../components/PatientLabReportsPanel';
import { PatientMedicalRecordsPanel } from '../components/PatientMedicalRecordsPanel';
import { PatientPrescriptionsPanel } from '../components/PatientPrescriptionsPanel';
import { PatientProfilePanel } from '../components/PatientProfilePanel';
import { PatientQueuePanel } from '../components/PatientQueuePanel';
import { PatientSecurityPanel } from '../components/PatientSecurityPanel';
import { PatientSupportPanel } from '../components/PatientSupportPanel';
import { apiRequest, formatDate, formatDateTime, formatINR } from '../lib/api';
import type {
  AppointmentRecord,
  DashboardOverview,
  DoctorRecord,
  InvoiceRecord,
  LabOrderRecord,
  PatientRecord,
  PrescriptionRecord,
  VitalRecordItem,
} from '../lib/types';

interface PortalData {
  patient: PatientRecord;
  appointments: AppointmentRecord[];
  vitals: VitalRecordItem[];
  labOrders: LabOrderRecord[];
  prescriptions: PrescriptionRecord[];
  invoices: InvoiceRecord[];
}

function getLocalDateTimeInputValue(date: Date): string {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

export type PatientSection =
  | 'overview'
  | 'profile'
  | 'appointments'
  | 'queue'
  | 'records'
  | 'labs'
  | 'prescriptions'
  | 'billing'
  | 'health'
  | 'telemedicine'
  | 'notifications'
  | 'support'
  | 'privacy';

export function PatientDashboard({ section = 'overview' }: { section?: PatientSection }) {
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [portal, setPortal] = useState<PortalData | null>(null);
  const [doctors, setDoctors] = useState<DoctorRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [bookModal, setBookModal] = useState(false);
  const [profileModal, setProfileModal] = useState(false);
  const [bookForm, setBookForm] = useState({
    doctorId: '',
    scheduledAt: getLocalDateTimeInputValue(new Date(Date.now() + 60 * 60_000)),
    reason: '',
  });
  const [error, setError] = useState('');
  const [paymentSuccess, setPaymentSuccess] = useState('');
  const [payingInvoiceId, setPayingInvoiceId] = useState<string | null>(null);
  const [booking, setBooking] = useState(false);

  // Compact calendar state
  const [calMonth, setCalMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [selectedDay, setSelectedDay] = useState<number | null>(() => new Date().getDate());

  async function load() {
    setLoading(true);
    setError('');
    try {
      const [ov, data, docs] = await Promise.all([
        apiRequest<DashboardOverview>('/dashboard/overview'),
        apiRequest<PortalData>('/patients/my-portal'),
        apiRequest<DoctorRecord[]>('/admin/doctors'),
      ]);
      setOverview(ov);
      setPortal(data);
      setDoctors(docs);
      if (docs.length > 0 && !bookForm.doctorId) {
        setBookForm((p) => ({ ...p, doctorId: docs[0]._id }));
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleBook(e: FormEvent) {
    e.preventDefault();
    const appointmentTime = new Date(bookForm.scheduledAt);
    if (Number.isNaN(appointmentTime.getTime()) || appointmentTime.getTime() <= Date.now()) {
      setError('Choose an appointment date and time in the future.');
      return;
    }
    setBooking(true);
    setError('');
    try {
      await apiRequest('/appointments', {
        method: 'POST',
        body: JSON.stringify({
          doctorId: bookForm.doctorId,
          scheduledAt: appointmentTime.toISOString(),
          slotLabel: appointmentTime.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }),
          visitType: 'OPD',
          priority: 'NORMAL',
          reason: bookForm.reason,
        }),
      });
      setBookModal(false);
      setBookForm({ ...bookForm, reason: '' });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Appointment booking failed');
    } finally {
      setBooking(false);
    }
  }

  async function handlePayOnline(inv: InvoiceRecord) {
    const due = Math.max(0, inv.totalMinor - inv.paidMinor);
    if (due <= 0) return;
    setError('');
    setPaymentSuccess('');
    setPayingInvoiceId(inv._id);
    try {
      await apiRequest(`/billing/invoices/${inv._id}/pay`, {
        method: 'POST',
        body: JSON.stringify({ method: 'ONLINE_GATEWAY', amountMinor: due }),
      });
      setPaymentSuccess(`Payment recorded for ${inv.invoiceNumber}.`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Payment could not be completed');
    } finally {
      setPayingInvoiceId(null);
    }
  }

  const latestVital = portal?.vitals[0];
  const unpaidInvoices = (portal?.invoices ?? []).filter(
    (i) => i.status !== 'PAID' && i.status !== 'CANCELLED' && i.status !== 'REFUNDED' && i.totalMinor - i.paidMinor > 0
  );
  const totalDue = unpaidInvoices.reduce((s, i) => s + Math.max(0, i.totalMinor - i.paidMinor), 0);

  const upcomingAppointments = useMemo(
    () =>
      (portal?.appointments ?? []).filter(
        (a) => a.status === 'SCHEDULED' || a.status === 'CHECKED_IN' || a.status === 'IN_CONSULTATION'
      ).sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime()),
    [portal?.appointments]
  );

  const totalConsultations = (portal?.appointments ?? []).filter((a) => a.status === 'COMPLETED').length;
  const pendingLabReports = (portal?.labOrders ?? []).filter((l) => l.sampleStatus !== 'COMPLETED').length;
  const activePrescriptions = (portal?.prescriptions ?? []).filter((p) => p.status === 'PENDING').length;

  const activities = useMemo(() => {
    if (!portal) return [];
    const list: Array<{ id: string; type: string; title: string; date: string }> = [];
    for (const a of portal.appointments.slice(0, 4)) {
      list.push({
        id: `a-${a._id}`,
        type: 'APPOINTMENT',
        title: `${a.visitType} with Dr. ${a.doctorId?.fullName ?? 'Doctor'} (${a.status})`,
        date: a.scheduledAt,
      });
    }
    for (const l of portal.labOrders.slice(0, 4)) {
      list.push({
        id: `l-${l._id}`,
        type: 'LAB',
        title: `Lab: ${l.testName} (${l.sampleStatus})`,
        date: l.createdAt,
      });
    }
    for (const rx of portal.prescriptions.slice(0, 4)) {
      list.push({
        id: `rx-${rx._id}`,
        type: 'PRESCRIPTION',
        title: `Prescription ${rx.rxNumber} (${rx.status})`,
        date: rx.createdAt,
      });
    }
    for (const inv of portal.invoices) {
      for (const p of inv.payments ?? []) {
        list.push({
          id: `p-${p.referenceId}`,
          type: 'PAYMENT',
          title: `Paid ${formatINR(p.amountMinor)} for ${inv.invoiceNumber}`,
          date: p.paidAt,
        });
      }
    }
    return list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 7);
  }, [portal]);

  const notifications = useMemo(() => {
    const items: Array<{ id: string; title: string; detail: string; unread: boolean }> = [];
    for (const a of upcomingAppointments.slice(0, 2)) {
      items.push({
        id: `na-${a._id}`,
        title: 'Upcoming Appointment',
        detail: `${formatDate(a.scheduledAt)} at ${a.slotLabel} with Dr. ${a.doctorId?.fullName ?? ''}`,
        unread: true,
      });
    }
    if (pendingLabReports > 0) {
      items.push({
        id: 'nl-pending',
        title: 'Lab Reports in Progress',
        detail: `${pendingLabReports} diagnostic report(s) are being processed.`,
        unread: true,
      });
    }
    if (totalDue > 0) {
      items.push({
        id: 'np-due',
        title: 'Payment Reminder',
        detail: `Outstanding balance of ${formatINR(totalDue)} across ${unpaidInvoices.length} invoice(s).`,
        unread: true,
      });
    }
    return items;
  }, [upcomingAppointments, pendingLabReports, totalDue, unpaidInvoices.length]);

  function renderPatientSection() {
    if (loading && !portal) {
      return <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">Loading patient portal...</div>;
    }
    if (error && !portal) {
      return <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>;
    }
    switch (section) {
      case 'appointments':
        return <PatientAppointmentsPanel appointments={portal?.appointments ?? []} doctors={doctors} onRefresh={load} />;
      case 'queue':
        return <PatientQueuePanel />;
      case 'records':
        return <PatientMedicalRecordsPanel />;
      case 'labs':
        return <PatientLabReportsPanel labOrders={portal?.labOrders ?? []} />;
      case 'prescriptions':
        return <PatientPrescriptionsPanel prescriptions={portal?.prescriptions ?? []} />;
      case 'profile':
        return portal ? <PatientProfilePanel patient={portal.patient} onUpdated={load} /> : null;
      case 'billing':
        return (
          <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">My invoices and payments</h2>
            {error && <div role="alert" className="rounded-lg bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}
            {paymentSuccess && <div role="status" className="rounded-lg bg-emerald-50 p-3 text-xs text-emerald-700">{paymentSuccess}</div>}
            {(portal?.invoices ?? []).length === 0 ? <p className="py-6 text-center text-xs text-slate-500">No invoices found.</p> : (
              <div className="overflow-x-auto"><table className="w-full text-left text-xs">
                <thead><tr className="border-b text-slate-500"><th className="py-2 pr-3">Invoice</th><th className="py-2 pr-3">Items</th><th className="py-2 pr-3">Total</th><th className="py-2 pr-3">Balance</th><th className="py-2 pr-3">Status</th><th className="py-2 text-right">Action</th></tr></thead>
                <tbody className="divide-y">{(portal?.invoices ?? []).map((invoice) => {
                  const balance = Math.max(0, invoice.totalMinor - invoice.paidMinor);
                  return <tr key={invoice._id}><td className="py-2 pr-3 font-mono">{invoice.invoiceNumber}</td><td className="py-2 pr-3">{invoice.items.map((item) => item.description).join(', ')}</td><td className="py-2 pr-3">{formatINR(invoice.totalMinor)}</td><td className="py-2 pr-3">{formatINR(balance)}</td><td className="py-2 pr-3"><StatusBadge value={invoice.status} /></td><td className="py-2 text-right">{balance > 0 && invoice.status !== 'DRAFT' && <button type="button" disabled={payingInvoiceId === invoice._id} onClick={() => void handlePayOnline(invoice)} className="rounded-lg bg-teal-700 px-3 py-1.5 text-white disabled:opacity-50">{payingInvoiceId === invoice._id ? 'Processing...' : 'Pay balance'}</button>}</td></tr>;
                })}</tbody>
              </table></div>
            )}
          </section>
        );
      case 'health':
        return (
          <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">Health monitoring</h2>
            {portal && <div className="grid gap-3 text-xs sm:grid-cols-3"><div className="rounded-lg bg-slate-50 p-3">Blood group<strong className="mt-1 block">{portal.patient.bloodGroup}</strong></div><div className="rounded-lg bg-slate-50 p-3">Allergies<strong className="mt-1 block">{portal.patient.allergies.join(', ') || 'None recorded'}</strong></div><div className="rounded-lg bg-slate-50 p-3">Care status<strong className="mt-1 block">{portal.patient.careStatus}</strong></div></div>}
            <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr className="border-b text-slate-500"><th className="py-2 pr-3">Recorded</th><th className="py-2 pr-3">Blood pressure</th><th className="py-2 pr-3">Heart rate</th><th className="py-2 pr-3">SpO2</th><th className="py-2">Temperature</th></tr></thead><tbody className="divide-y">{(portal?.vitals ?? []).map((vital) => <tr key={vital._id}><td className="py-2 pr-3">{formatDateTime(vital.createdAt)}</td><td className="py-2 pr-3">{vital.bpSystolic}/{vital.bpDiastolic}</td><td className="py-2 pr-3">{vital.heartRate} bpm</td><td className="py-2 pr-3">{vital.spo2}%</td><td className="py-2">{vital.temperatureC} °C</td></tr>)}</tbody></table></div>
            {(portal?.vitals ?? []).length === 0 && <p className="text-xs text-slate-500">No vitals recorded yet.</p>}
          </section>
        );
      case 'telemedicine':
        return <div className="space-y-3"><div className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-xs text-sky-900">Schedule a telemedicine appointment. Video calling is not configured in this installation; the booking enters the same clinician queue as other appointments.</div><PatientAppointmentsPanel appointments={(portal?.appointments ?? []).filter((appointment) => appointment.visitType === 'TELEMEDICINE')} doctors={doctors} onRefresh={load} defaultVisitType="TELEMEDICINE" /></div>;
      case 'notifications':
        return <section className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="mb-3 text-sm font-semibold text-slate-900">Notifications</h2>{notifications.length === 0 ? <p className="text-xs text-slate-500">No new notices.</p> : <div className="space-y-2">{notifications.map((notice) => <article key={notice.id} className="rounded-lg border border-slate-100 p-3"><strong className="text-xs">{notice.title}</strong><p className="mt-1 text-xs text-slate-600">{notice.detail}</p></article>)}</div>}</section>;
      case 'support':
        return <PatientSupportPanel />;
      case 'privacy':
        return <PatientSecurityPanel />;
      default:
        return null;
    }
  }

  const daysInMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 0).getDate();
  const firstWeekday = calMonth.getDay();
  const apptDays = new Set(
    (portal?.appointments ?? [])
      .filter((a) => {
        const d = new Date(a.scheduledAt);
        return d.getFullYear() === calMonth.getFullYear() && d.getMonth() === calMonth.getMonth();
      })
      .map((a) => new Date(a.scheduledAt).getDate())
  );

  return (
    <AppShell
      title="Patient Health Portal Dashboard"
      subtitle={
        portal
          ? `${portal.patient.fullName} • ${portal.patient.mrn} • Blood Group ${portal.patient.bloodGroup}`
          : 'Personal appointments, diagnostic lab reports, e-prescriptions & online billing'
      }
      dbStatus={overview?.dbStatus}
    >
      {section !== 'overview' ? (
        renderPatientSection()
      ) : (
        <>
      {error && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs">
          {error} (Note: Switch to the Patient role from the sidebar to view Arjun Reddy&apos;s patient portal.)
        </div>
      )}

      {/* Welcome Header & Quick Actions */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-teal-600 text-white flex items-center justify-center shrink-0">
            <User className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-slate-900">
                Welcome back{portal ? `, ${portal.patient.fullName}` : ''}
              </h2>
              {portal && <StatusBadge value={portal.patient.careStatus} />}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {portal ? `MRN: ${portal.patient.mrn} • Phone: ${portal.patient.phone}` : 'Loading patient profile...'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setBookModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" /> Book Appointment
          </button>
          <button
            type="button"
            onClick={() => setProfileModal(true)}
            className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            My Profile
          </button>
        </div>
      </div>

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <KpiCard title="Upcoming Appointments" value={loading ? '—' : upcomingAppointments.length} icon={Calendar} tone="teal" />
        <KpiCard title="Total Consultations" value={loading ? '—' : totalConsultations} icon={Stethoscope} tone="navy" />
        <KpiCard title="Pending Lab Reports" value={loading ? '—' : pendingLabReports} icon={FlaskConical} tone="amber" />
        <KpiCard title="Active Prescriptions" value={loading ? '—' : activePrescriptions} icon={Pill} tone="indigo" />
        <KpiCard title="Pending Payments" value={loading ? '—' : unpaidInvoices.length} icon={CreditCard} tone="purple" />
        <KpiCard title="Outstanding Balance" value={loading ? '—' : formatINR(totalDue)} icon={HeartPulse} tone="rose" />
      </div>

      {/* Upcoming Appointments & Compact Calendar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Upcoming Appointments</h3>
          {upcomingAppointments.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">No upcoming appointments scheduled</p>
          ) : (
            <div className="space-y-2.5">
              {upcomingAppointments.map((a) => (
                <div key={a._id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-slate-900">
                      Dr. {a.doctorId?.fullName} • {a.doctorId?.specialization}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {formatDate(a.scheduledAt)} at {a.slotLabel} • {a.departmentId?.name ?? 'OPD'} • {a.visitType}
                    </div>
                  </div>
                  <StatusBadge value={a.status} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900">
              {calMonth.toLocaleString('en-US', { month: 'long', year: 'numeric' })}
            </h3>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  const today = new Date();
                  setCalMonth(new Date(today.getFullYear(), today.getMonth(), 1));
                  setSelectedDay(today.getDate());
                }}
                className="px-2 py-1 rounded border border-slate-200 text-[11px] text-slate-600 hover:bg-slate-50"
              >
                Today
              </button>
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => {
                  setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1));
                  setSelectedDay(null);
                }}
                className="p-1 rounded border border-slate-200 hover:bg-slate-50"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Next month"
                onClick={() => {
                  setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1));
                  setSelectedDay(null);
                }}
                className="p-1 rounded border border-slate-200 hover:bg-slate-50"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-slate-400 mb-1">
            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => <div key={d}>{d}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-xs">
            {Array.from({ length: firstWeekday }).map((_, i) => <div key={`e-${i}`} />)}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const hasAppt = apptDays.has(day);
              const isSelected = selectedDay === day;
              return (
                <button
                  key={day}
                  type="button"
                  aria-label={`${new Date(calMonth.getFullYear(), calMonth.getMonth(), day).toLocaleDateString('en-US', {
                    weekday: 'long',
                    month: 'long',
                    day: 'numeric',
                    year: 'numeric',
                  })}${hasAppt ? ', appointment scheduled' : ''}`}
                  aria-pressed={isSelected}
                  onClick={() => setSelectedDay(day)}
                  className={`py-1.5 rounded-lg relative ${
                    isSelected ? 'bg-teal-600 text-white font-semibold' : 'hover:bg-slate-100 text-slate-700'
                  }`}
                >
                  {day}
                  {hasAppt && (
                    <span className={`w-1.5 h-1.5 rounded-full absolute bottom-0.5 left-1/2 -translate-x-1/2 ${isSelected ? 'bg-white' : 'bg-teal-500'}`} />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Health Summary, Recent Activities & Notifications */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-teal-600" />
            <h3 className="text-sm font-semibold text-slate-900">Health Summary</h3>
          </div>
          <div className="text-xs space-y-2">
            <div className="flex justify-between"><span className="text-slate-500">Blood Group</span><span className="font-semibold">{portal?.patient.bloodGroup ?? '—'}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Allergies</span><span className="font-semibold">{portal?.patient.allergies?.length ? portal.patient.allergies.join(', ') : 'None recorded'}</span></div>
            <div className="flex justify-between">
              <span className="text-slate-500">Latest BP / SpO2</span>
              <span className="font-semibold">
                {latestVital ? `${latestVital.bpSystolic}/${latestVital.bpDiastolic} • ${latestVital.spo2}%` : 'No vitals yet'}
              </span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center gap-2 mb-3">
            <Clock className="w-4 h-4 text-purple-600" />
            <h3 className="text-sm font-semibold text-slate-900">Recent Activities</h3>
          </div>
          {activities.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No recent activity</p>
          ) : (
            <div className="space-y-2 text-xs">
              {activities.map((act) => (
                <div key={act.id} className="flex justify-between gap-2 border-b border-slate-100 pb-1.5">
                  <span className="text-slate-700 truncate">{act.title}</span>
                  <span className="text-[11px] text-slate-400 shrink-0">{formatDate(act.date)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center gap-2 mb-3">
            <Bell className="w-4 h-4 text-amber-500" />
            <h3 className="text-sm font-semibold text-slate-900">Notifications</h3>
          </div>
          {notifications.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">You are all caught up</p>
          ) : (
            <div className="space-y-2 text-xs">
              {notifications.map((n) => (
                <div key={n.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="font-semibold text-slate-900">{n.title}</div>
                  <div className="text-[11px] text-slate-600">{n.detail}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Invoices */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">My Invoices & Online Payments</h3>
        {(portal?.invoices ?? []).length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">No invoices found</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase">
                  <th className="py-2 pr-3">Invoice</th>
                  <th className="py-2 pr-3">Department</th>
                  <th className="py-2 pr-3">Total</th>
                  <th className="py-2 pr-3">Paid</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(portal?.invoices ?? []).map((inv) => {
                  const due = Math.max(0, inv.totalMinor - inv.paidMinor);
                  return (
                    <tr key={inv._id}>
                      <td className="py-2 pr-3 font-mono font-semibold">{inv.invoiceNumber}</td>
                      <td className="py-2 pr-3">{inv.departmentName}</td>
                      <td className="py-2 pr-3 font-semibold">{formatINR(inv.totalMinor)}</td>
                      <td className="py-2 pr-3 text-teal-700 font-semibold">{formatINR(inv.paidMinor)}</td>
                      <td className="py-2 pr-3"><StatusBadge value={inv.status} /></td>
                      <td className="py-2 text-right">
                        {due > 0 && (
                          <button
                            type="button"
                            onClick={() => handlePayOnline(inv)}
                            className="px-2.5 py-1 rounded-lg bg-teal-600 text-white text-[11px] font-semibold"
                          >
                            Pay {formatINR(due)}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

        </>
      )}

      {/* Book Appointment Modal */}
      <Modal open={bookModal} title="Book New OPD Appointment" onClose={() => setBookModal(false)}>
        <form onSubmit={handleBook} className="space-y-3">
          <select
            value={bookForm.doctorId}
            onChange={(e) => setBookForm({ ...bookForm, doctorId: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          >
            {doctors.map((d) => (
              <option key={d._id} value={d._id}>Dr. {d.fullName} ({d.specialization})</option>
            ))}
          </select>
          <input
            required
            type="datetime-local"
            min={getLocalDateTimeInputValue(new Date(Date.now() + 60_000))}
            value={bookForm.scheduledAt}
            onChange={(e) => setBookForm({ ...bookForm, scheduledAt: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
          <textarea
            required
            rows={2}
            placeholder="Reason for visit..."
            value={bookForm.reason}
            onChange={(e) => setBookForm({ ...bookForm, reason: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
          <button type="submit" disabled={booking} className="w-full py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold disabled:opacity-60">
            {booking ? 'Booking...' : 'Confirm Booking'}
          </button>
        </form>
      </Modal>

      {/* Profile Modal */}
      <Modal open={profileModal} title="Patient Profile" onClose={() => setProfileModal(false)}>
        {portal && (
          <div className="space-y-2 text-xs">
            <div className="flex justify-between"><span className="text-slate-500">Full Name</span><span className="font-semibold">{portal.patient.fullName}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">MRN</span><span className="font-mono font-semibold">{portal.patient.mrn}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Phone</span><span>{portal.patient.phone}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Blood Group</span><span>{portal.patient.bloodGroup}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">Address</span><span>{portal.patient.address}</span></div>
            <div className="text-[11px] text-slate-400 pt-2">Last updated: {formatDateTime(latestVital?.createdAt)}</div>
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
