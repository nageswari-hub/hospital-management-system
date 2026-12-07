import { useEffect, useState, type FormEvent } from 'react';
import { Calendar, CreditCard, FlaskConical, HeartPulse, Pill, Plus } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { KpiCard } from '../components/KpiCard';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { apiRequest, formatDate, formatINR } from '../lib/api';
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

export function PatientDashboard() {
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [portal, setPortal] = useState<PortalData | null>(null);
  const [doctors, setDoctors] = useState<DoctorRecord[]>([]);
  const [bookModal, setBookModal] = useState(false);
  const [bookForm, setBookForm] = useState({ doctorId: '', slotLabel: '05:00 PM', reason: '' });
  const [error, setError] = useState('');

  async function load() {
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
  }

  useEffect(() => {
    load().catch((e) => setError((e as Error).message));
  }, []);

  async function handleBook(e: FormEvent) {
    e.preventDefault();
    await apiRequest('/appointments', {
      method: 'POST',
      body: JSON.stringify({
        doctorId: bookForm.doctorId,
        scheduledAt: new Date().toISOString(),
        slotLabel: bookForm.slotLabel,
        visitType: 'OPD',
        priority: 'NORMAL',
        reason: bookForm.reason,
      }),
    });
    setBookModal(false);
    setBookForm({ ...bookForm, reason: '' });
    await load();
  }

  async function handlePayOnline(inv: InvoiceRecord) {
    const due = Math.max(0, inv.totalMinor - inv.paidMinor);
    if (due <= 0) return;
    await apiRequest(`/billing/invoices/${inv._id}/pay`, {
      method: 'POST',
      body: JSON.stringify({ method: 'ONLINE_GATEWAY', amountMinor: due }),
    });
    await load();
  }

  const latestVital = portal?.vitals[0];
  const totalDue = (portal?.invoices ?? []).reduce(
    (s, i) => s + Math.max(0, i.totalMinor - i.paidMinor),
    0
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
      {error && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs">
          {error} (Note: Switch to the Patient role from the sidebar to view Arjun Reddy&apos;s patient portal.)
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="My Appointments"
          value={portal?.appointments.length ?? 0}
          icon={Calendar}
          tone="teal"
        />
        <KpiCard
          title="Lab Reports"
          value={portal?.labOrders.length ?? 0}
          icon={FlaskConical}
          tone="indigo"
        />
        <KpiCard
          title="Prescriptions"
          value={portal?.prescriptions.length ?? 0}
          icon={Pill}
          tone="navy"
        />
        <KpiCard
          title="Outstanding Balance"
          value={formatINR(totalDue)}
          icon={CreditCard}
          tone="rose"
        />
      </div>

      {/* Latest Vitals Banner & Book CTA */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="p-3 rounded-xl bg-rose-50 text-rose-600">
            <HeartPulse className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Latest Recorded Vitals</h3>
            {latestVital ? (
              <p className="text-xs text-slate-600 mt-0.5">
                BP <strong>{latestVital.bpSystolic}/{latestVital.bpDiastolic}</strong> mmHg • HR{' '}
                <strong>{latestVital.heartRate}</strong> bpm • SpO2{' '}
                <strong className="text-teal-700">{latestVital.spo2}%</strong> • Temp{' '}
                <strong>{latestVital.temperatureC}°C</strong>
              </p>
            ) : (
              <p className="text-xs text-slate-500">No vitals recorded yet</p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setBookModal(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
        >
          <Plus className="w-4 h-4" /> Book Doctor Appointment
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Appointments & Prescriptions */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">My Appointments</h3>
          <div className="space-y-2.5">
            {(portal?.appointments ?? []).map((a) => (
              <div key={a._id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-semibold text-slate-900">
                    {a.doctorId?.fullName} ({a.departmentId?.name})
                  </div>
                  <div className="text-slate-500">
                    {a.tokenNumber} • {a.slotLabel} • {a.reason}
                  </div>
                </div>
                <StatusBadge value={a.status} />
              </div>
            ))}
          </div>

          <h3 className="text-sm font-semibold text-slate-900 pt-2">My Prescriptions</h3>
          <div className="space-y-2.5">
            {(portal?.prescriptions ?? []).map((rx) => (
              <div key={rx._id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold">{rx.rxNumber}</span>
                  <StatusBadge value={rx.status} />
                </div>
                <div className="mt-1.5 space-y-1">
                  {rx.items.map((item, i) => (
                    <div key={i} className="text-slate-700">
                      • <strong>{item.medicineName}</strong> ({item.dosage}, {item.frequency}) — Qty {item.quantity}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Lab Reports & Invoices */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">My Diagnostic Lab Reports</h3>
          <div className="space-y-2.5">
            {(portal?.labOrders ?? []).map((lab) => (
              <div key={lab._id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-semibold text-slate-900">{lab.testName}</div>
                  <div className="text-slate-500">
                    {lab.orderCode} •{' '}
                    {lab.resultValue ? `Result: ${lab.resultValue} ${lab.unit ?? ''}` : lab.sampleStatus}
                  </div>
                </div>
                <StatusBadge value={lab.flag} />
              </div>
            ))}
          </div>

          <h3 className="text-sm font-semibold text-slate-900 pt-2">My Invoices & Online Payment</h3>
          <div className="space-y-2.5">
            {(portal?.invoices ?? []).map((inv) => {
              const due = Math.max(0, inv.totalMinor - inv.paidMinor);
              return (
                <div key={inv._id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-mono font-bold text-slate-900">{inv.invoiceNumber}</div>
                    <div className="text-slate-500">
                      Total {formatINR(inv.totalMinor)} • Paid {formatINR(inv.paidMinor)} • Due {formatDate(inv.dueDate)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge value={inv.status} />
                    {due > 0 && (
                      <button
                        type="button"
                        onClick={() => handlePayOnline(inv)}
                        className="px-2.5 py-1 rounded-lg bg-teal-600 text-white font-semibold"
                      >
                        Pay {formatINR(due)}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <Modal open={bookModal} title="Book New Appointment" onClose={() => setBookModal(false)}>
        <form onSubmit={handleBook} className="space-y-3">
          <select
            value={bookForm.doctorId}
            onChange={(e) => setBookForm({ ...bookForm, doctorId: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          >
            {doctors.map((d) => (
              <option key={d._id} value={d._id}>
                {d.fullName} — {d.specialization} ({formatINR(d.consultationFeeMinor)})
              </option>
            ))}
          </select>
          <input
            required
            placeholder="Preferred Slot (e.g. 05:00 PM)"
            value={bookForm.slotLabel}
            onChange={(e) => setBookForm({ ...bookForm, slotLabel: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
          <input
            required
            placeholder="Reason / Symptoms"
            value={bookForm.reason}
            onChange={(e) => setBookForm({ ...bookForm, reason: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
          <button type="submit" className="w-full py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold">
            Confirm Booking
          </button>
        </form>
      </Modal>
    </AppShell>
  );
}
