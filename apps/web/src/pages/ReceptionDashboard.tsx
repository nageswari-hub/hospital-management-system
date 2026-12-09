import { useEffect, useState, type FormEvent } from 'react';
import { CalendarPlus, CheckCircle2, Loader2, Search, UserPlus, Users } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { KpiCard } from '../components/KpiCard';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { apiRequest, formatINR } from '../lib/api';
import type { AppointmentRecord, DashboardOverview, DoctorRecord, PatientRecord } from '../lib/types';

export function ReceptionDashboard() {
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [doctors, setDoctors] = useState<DoctorRecord[]>([]);
  const [appointments, setAppointments] = useState<AppointmentRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [careFilter, setCareFilter] = useState<string>('ALL');
  const [query, setQuery] = useState('');
  const [patientModal, setPatientModal] = useState(false);
  const [apptModal, setApptModal] = useState(false);
  const [error, setError] = useState('');
  const [actionRow, setActionRow] = useState<{ id: string; type: 'check_in' | 'cancel' } | null>(null);
  const [queueNotice, setQueueNotice] = useState<{ tokenNumber: string; message: string } | null>(null);

  const [patientForm, setPatientForm] = useState({
    fullName: '',
    dateOfBirth: '1992-05-15',
    gender: 'MALE',
    bloodGroup: 'O+',
    phone: '',
    address: '',
    emergencyName: '',
    emergencyRelation: 'Spouse',
    emergencyPhone: '',
  });

  const [apptForm, setApptForm] = useState({
    patientId: '',
    doctorId: '',
    slotLabel: '04:00 PM',
    visitType: 'OPD',
    priority: 'NORMAL',
    reason: '',
  });

  async function load(q = '') {
    const [ov, pts, docs, appts] = await Promise.all([
      apiRequest<DashboardOverview>('/dashboard/overview'),
      apiRequest<PatientRecord[]>(`/patients${q ? `?q=${encodeURIComponent(q)}` : ''}`),
      apiRequest<DoctorRecord[]>('/admin/doctors'),
      apiRequest<AppointmentRecord[]>('/appointments'),
    ]);
    setOverview(ov);
    setPatients(pts);
    setDoctors(docs);
    setAppointments(appts);
    if (pts.length > 0 && !apptForm.patientId) setApptForm((p) => ({ ...p, patientId: pts[0]._id }));
    if (docs.length > 0 && !apptForm.doctorId) setApptForm((p) => ({ ...p, doctorId: docs[0]._id }));
  }

  useEffect(() => {
    load().catch((err) => setError((err as Error).message));
  }, []);

  async function handleCreatePatient(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/patients', {
      method: 'POST',
      body: JSON.stringify({
        fullName: patientForm.fullName,
        dateOfBirth: patientForm.dateOfBirth,
        gender: patientForm.gender,
        bloodGroup: patientForm.bloodGroup,
        phone: patientForm.phone,
        address: patientForm.address,
        emergencyContact: {
          name: patientForm.emergencyName,
          relation: patientForm.emergencyRelation,
          phone: patientForm.emergencyPhone,
        },
      }),
    });
    setPatientModal(false);
    await load(query);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function handleBookAppointment(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const created = await apiRequest<AppointmentRecord>('/appointments', {
        method: 'POST',
        body: JSON.stringify({
          ...apptForm,
          scheduledAt: new Date().toISOString(),
        }),
      });
      if (created?.tokenNumber) {
        setQueueNotice({
          tokenNumber: created.tokenNumber,
          message: `Appointment booked${created.patientId?.fullName ? ` for ${created.patientId.fullName}` : ''} — generated token`,
        });
      }
      setApptModal(false);
      await load(query);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function handleCheckIn(appt: AppointmentRecord) {
    if (actionRow?.id === appt._id) return;
    setError('');
    setQueueNotice(null);
    setActionRow({ id: appt._id, type: 'check_in' });
    try {
      const updated = await apiRequest<AppointmentRecord>(`/appointments/${appt._id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'CHECKED_IN' }),
      });
      const tokenNumber = updated?.tokenNumber || appt.tokenNumber;
      setQueueNotice({
        tokenNumber,
        message: `${appt.patientId?.fullName ? `${appt.patientId.fullName} checked in` : 'Patient checked in'} — Token`,
      });
      await load(query);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setActionRow(null);
    }
  }

  async function handleToggleDoctorAvailability(id: string) {
    await apiRequest(`/admin/doctors/${id}/availability`, { method: 'PATCH' });
    await load(query);
  }

  async function handleCancelAppointment(appt: AppointmentRecord) {
    if (actionRow?.id === appt._id) return;
    setError('');
    setQueueNotice(null);
    setActionRow({ id: appt._id, type: 'cancel' });
    try {
      await apiRequest(`/appointments/${appt._id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'CANCELLED' }),
      });
      await load(query);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setActionRow(null);
    }
  }

  return (
    <AppShell
      title="Front Desk, Reception & OPD Dashboard"
      subtitle="Patient MRN registration, OPD token queue, check-in desk & doctor availability"
      dbStatus={overview?.dbStatus}
    >
      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="font-semibold underline">Dismiss</button>
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard title="Total Registered Patients" value={patients.length} icon={Users} tone="navy" />
        <KpiCard
          title="Checked-In Queue"
          value={appointments.filter((a) => a.status === 'CHECKED_IN').length}
          icon={CheckCircle2}
          tone="teal"
        />
        <KpiCard title="On-Duty Consultants" value={doctors.length} icon={CalendarPlus} tone="indigo" />
      </div>

      {/* Action Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            placeholder="Search patient by name, MRN, or phone..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              load(e.target.value).catch(console.error);
            }}
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-xs"
          />
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPatientModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F2942] hover:bg-slate-800 text-white text-xs font-semibold"
          >
            <UserPlus className="w-4 h-4" /> Register Patient
          </button>
          <button
            type="button"
            onClick={() => setApptModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
          >
            <CalendarPlus className="w-4 h-4" /> Book Appointment
          </button>
        </div>
      </div>

      {/* Appointments & Patients */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-semibold text-slate-900">
              OPD Token Queue ({statusFilter === 'ALL' ? appointments.length : appointments.filter((a) => a.status === statusFilter).length})
            </h3>
            <select
              aria-label="Filter queue by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700"
            >
              <option value="ALL">All Statuses</option>
              {['SCHEDULED', 'CHECKED_IN', 'IN_CONSULTATION', 'COMPLETED', 'CANCELLED'].map((s) => (
                <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
              ))}
            </select>
          </div>
          {queueNotice && (
            <div className="mb-3 p-2.5 rounded-xl bg-teal-50 border border-teal-200 text-teal-800 text-xs flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                <span>
                  {queueNotice.message}{' '}
                  <span className="font-mono font-bold px-1.5 py-0.5 rounded bg-teal-100 border border-teal-300">
                    {queueNotice.tokenNumber}
                  </span>
                </span>
              </div>
              <button type="button" onClick={() => setQueueNotice(null)} className="font-semibold underline shrink-0">
                Dismiss
              </button>
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase">
                  <th className="py-2 pr-3">Token</th>
                  <th className="py-2 pr-3">Patient</th>
                  <th className="py-2 pr-3">Doctor</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(statusFilter === 'ALL'
                  ? appointments
                  : appointments.filter((a) => a.status === statusFilter)
                ).map((a) => (
                  <tr key={a._id}>
                    <td className="py-2.5 pr-3 font-mono font-semibold">{a.tokenNumber}</td>
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold text-slate-900">{a.patientId?.fullName}</div>
                      <div className="text-[11px] text-slate-500">{a.patientId?.mrn}</div>
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="text-slate-800">{a.doctorId?.fullName}</div>
                      <div className="text-[11px] text-slate-500">{a.slotLabel}</div>
                    </td>
                    <td className="py-2.5 pr-3">
                      <StatusBadge value={a.status} />
                    </td>
                    <td className="py-2.5 text-right space-x-1.5">
                      {a.status === 'SCHEDULED' && (
                        <>
                          <button
                            type="button"
                            disabled={actionRow?.id === a._id}
                            onClick={() => handleCheckIn(a)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-[11px] font-medium"
                          >
                            {actionRow?.id === a._id && actionRow.type === 'check_in' && (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            )}
                            {actionRow?.id === a._id && actionRow.type === 'check_in' ? 'Checking In...' : 'Check In'}
                          </button>
                          <button
                            type="button"
                            disabled={actionRow?.id === a._id}
                            onClick={() => handleCancelAppointment(a)}
                            className="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 disabled:opacity-60 disabled:cursor-not-allowed text-[11px] font-medium"
                          >
                            {actionRow?.id === a._id && actionRow.type === 'cancel' ? 'Cancelling...' : 'Cancel'}
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Patient Directory ({careFilter === 'ALL' ? patients.length : patients.filter((p) => p.careStatus === careFilter).length})
            </h3>
            <select
              aria-label="Filter patients by care status"
              value={careFilter}
              onChange={(e) => setCareFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700"
            >
              <option value="ALL">All Care Types</option>
              <option value="OPD">OPD</option>
              <option value="IPD">IPD</option>
              <option value="DISCHARGED">DISCHARGED</option>
            </select>
          </div>
          <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
            {(careFilter === 'ALL' ? patients : patients.filter((p) => p.careStatus === careFilter)).map((p) => (
              <div key={p._id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-slate-900">
                    {p.fullName} <span className="font-mono text-slate-500">({p.mrn})</span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {p.gender} • {p.bloodGroup} • {p.phone}
                  </div>
                </div>
                <StatusBadge value={p.careStatus} />
              </div>
            ))}
          </div>

          <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wider mt-5 mb-2">
            Doctor Fee Schedule
          </h4>
          <div className="space-y-2">
            {doctors.map((d) => (
              <div key={d._id} className="flex items-center justify-between text-xs p-2.5 rounded-lg bg-slate-50">
                <div>
                  <div className="font-semibold text-slate-900">{d.fullName}</div>
                  <div className="text-[11px] text-slate-500">{d.departmentId?.name} • {d.shiftLabel}</div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-teal-700">{formatINR(d.consultationFeeMinor)}</span>
                  <button
                    type="button"
                    onClick={() => handleToggleDoctorAvailability(d._id)}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                      d.available
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-200 text-slate-600 border-slate-300'
                    }`}
                  >
                    {d.available ? 'Available' : 'On Leave'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Register Patient Modal */}
      <Modal open={patientModal} title="Register New Patient (Auto-MRN)" onClose={() => setPatientModal(false)}>
        <form onSubmit={handleCreatePatient} className="space-y-3">
          <input
            required
            placeholder="Full Name"
            value={patientForm.fullName}
            onChange={(e) => setPatientForm({ ...patientForm, fullName: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
          <div className="grid grid-cols-3 gap-2">
            <input
              type="date"
              required
              value={patientForm.dateOfBirth}
              onChange={(e) => setPatientForm({ ...patientForm, dateOfBirth: e.target.value })}
              className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
            />
            <select
              value={patientForm.gender}
              onChange={(e) => setPatientForm({ ...patientForm, gender: e.target.value })}
              className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
            >
              <option value="MALE">MALE</option>
              <option value="FEMALE">FEMALE</option>
              <option value="OTHER">OTHER</option>
            </select>
            <select
              value={patientForm.bloodGroup}
              onChange={(e) => setPatientForm({ ...patientForm, bloodGroup: e.target.value })}
              className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
            >
              {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((bg) => (
                <option key={bg} value={bg}>{bg}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              required
              placeholder="Phone Number"
              value={patientForm.phone}
              onChange={(e) => setPatientForm({ ...patientForm, phone: e.target.value })}
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            <input
              required
              placeholder="Address / City"
              value={patientForm.address}
              onChange={(e) => setPatientForm({ ...patientForm, address: e.target.value })}
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              required
              placeholder="Emergency Contact Name"
              value={patientForm.emergencyName}
              onChange={(e) => setPatientForm({ ...patientForm, emergencyName: e.target.value })}
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            <input
              required
              placeholder="Emergency Phone"
              value={patientForm.emergencyPhone}
              onChange={(e) => setPatientForm({ ...patientForm, emergencyPhone: e.target.value })}
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <button type="submit" className="w-full py-2.5 rounded-xl bg-[#0F2942] text-white text-sm font-semibold">
            Create Patient Record
          </button>
        </form>
      </Modal>

      {/* Book Appointment Modal */}
      <Modal open={apptModal} title="Book OPD / Emergency Appointment" onClose={() => setApptModal(false)}>
        <form onSubmit={handleBookAppointment} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Patient</label>
            <select
              value={apptForm.patientId}
              onChange={(e) => setApptForm({ ...apptForm, patientId: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            >
              {patients.map((p) => (
                <option key={p._id} value={p._id}>{p.fullName} ({p.mrn})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Doctor</label>
            <select
              value={apptForm.doctorId}
              onChange={(e) => setApptForm({ ...apptForm, doctorId: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            >
              {doctors.map((d) => (
                <option key={d._id} value={d._id} disabled={!d.available}>
                  {d.fullName} — {d.specialization}{!d.available ? ' (On Leave)' : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <input
              value={apptForm.slotLabel}
              onChange={(e) => setApptForm({ ...apptForm, slotLabel: e.target.value })}
              className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
            />
            <select
              value={apptForm.visitType}
              onChange={(e) => setApptForm({ ...apptForm, visitType: e.target.value })}
              className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
            >
              <option value="OPD">OPD</option>
              <option value="FOLLOW_UP">FOLLOW_UP</option>
              <option value="EMERGENCY">EMERGENCY</option>
            </select>
            <select
              value={apptForm.priority}
              onChange={(e) => setApptForm({ ...apptForm, priority: e.target.value })}
              className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
            >
              <option value="NORMAL">NORMAL</option>
              <option value="URGENT">URGENT</option>
              <option value="EMERGENCY">EMERGENCY</option>
            </select>
          </div>
          <input
            required
            placeholder="Reason for visit"
            value={apptForm.reason}
            onChange={(e) => setApptForm({ ...apptForm, reason: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
          <button type="submit" className="w-full py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold">
            Generate Token & Schedule
          </button>
        </form>
      </Modal>
    </AppShell>
  );
}
