import { useEffect, useState, type FormEvent } from 'react';
import { CalendarPlus, CheckCircle2, Search, Sparkles, UserPlus, Users } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { KpiCard } from '../components/KpiCard';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { apiRequest, formatINR } from '../lib/api';
import type { AppointmentRecord, DashboardOverview, DoctorRecord, PatientRecord } from '../lib/types';

const INITIAL_PATIENT_FORM = {
  fullName: '',
  dateOfBirth: '1992-05-15',
  gender: 'MALE',
  bloodGroup: 'O+',
  phone: '',
  allergies: '',
  address: '',
  emergencyName: '',
  emergencyRelation: 'Spouse',
  emergencyPhone: '',
};

function computeAgeLabel(dateOfBirth: string): string {
  if (!dateOfBirth) return '';
  const dob = new Date(dateOfBirth);
  if (Number.isNaN(dob.getTime())) return '';
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const monthDiff = today.getMonth() - dob.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
    age -= 1;
  }
  return age >= 0 && age <= 130 ? `${age} yrs` : '';
}

function parseAllergies(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
    )
  );
}

function isValidPhone(phone: string): boolean {
  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D/g, '');
  return /^[+\d\s()-]{7,20}$/.test(trimmed) && digits.length >= 7 && digits.length <= 15;
}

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
  const [patientModalError, setPatientModalError] = useState('');
  const [submittingPatient, setSubmittingPatient] = useState(false);
  const [registeredBanner, setRegisteredBanner] = useState<{ fullName: string; mrn: string } | null>(null);

  const [patientForm, setPatientForm] = useState(INITIAL_PATIENT_FORM);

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
    setPatientModalError('');

    const fullName = patientForm.fullName.trim();
    const phone = patientForm.phone.trim();
    const address = patientForm.address.trim();
    const emergencyName = patientForm.emergencyName.trim();
    const emergencyRelation = patientForm.emergencyRelation.trim();
    const emergencyPhone = patientForm.emergencyPhone.trim();

    if (fullName.length < 2) {
      setPatientModalError('Full name must be at least 2 characters.');
      return;
    }
    if (!patientForm.dateOfBirth || !computeAgeLabel(patientForm.dateOfBirth)) {
      setPatientModalError('Please enter a valid date of birth.');
      return;
    }
    if (!isValidPhone(phone)) {
      setPatientModalError('Please enter a valid phone number (7–15 digits).');
      return;
    }
    if (address.length < 3) {
      setPatientModalError('Address must be at least 3 characters.');
      return;
    }
    if (emergencyName.length < 2 || emergencyRelation.length < 2 || !isValidPhone(emergencyPhone)) {
      setPatientModalError('Please provide a valid emergency contact name, relation, and phone number.');
      return;
    }

    setSubmittingPatient(true);
    try {
      const created = await apiRequest<PatientRecord>('/patients', {
        method: 'POST',
        body: JSON.stringify({
          fullName,
          dateOfBirth: patientForm.dateOfBirth,
          gender: patientForm.gender,
          bloodGroup: patientForm.bloodGroup,
          phone,
          allergies: parseAllergies(patientForm.allergies),
          address,
          emergencyContact: {
            name: emergencyName,
            relation: emergencyRelation,
            phone: emergencyPhone,
          },
        }),
      });
      setRegisteredBanner({ fullName: created.fullName, mrn: created.mrn });
      setPatientForm(INITIAL_PATIENT_FORM);
      setPatientModal(false);
      await load(query);
    } catch (err) {
      setPatientModalError((err as Error).message);
    } finally {
      setSubmittingPatient(false);
    }
  }

  async function handleBookAppointment(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/appointments', {
      method: 'POST',
      body: JSON.stringify({
        ...apptForm,
        scheduledAt: new Date().toISOString(),
      }),
    });
    setApptModal(false);
    await load(query);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function handleCheckIn(id: string) {
    await apiRequest(`/appointments/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'CHECKED_IN' }),
    });
    await load(query);
  }

  async function handleToggleDoctorAvailability(id: string) {
    await apiRequest(`/admin/doctors/${id}/availability`, { method: 'PATCH' });
    await load(query);
  }

  async function handleCancelAppointment(id: string) {
    await apiRequest(`/appointments/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'CANCELLED' }),
    });
    await load(query);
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
      {registeredBanner && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              Registered <span className="font-semibold">{registeredBanner.fullName}</span> with Auto-MRN{' '}
              <span className="font-mono font-bold px-1.5 py-0.5 rounded bg-emerald-100 border border-emerald-300">
                {registeredBanner.mrn}
              </span>
            </span>
          </div>
          <button type="button" onClick={() => setRegisteredBanner(null)} className="font-semibold underline">
            Dismiss
          </button>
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
            onClick={() => {
              setPatientModalError('');
              setPatientModal(true);
            }}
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
                            onClick={() => handleCheckIn(a._id)}
                            className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-medium"
                          >
                            Check In
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCancelAppointment(a._id)}
                            className="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-[11px] font-medium"
                          >
                            Cancel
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
      <Modal
        open={patientModal}
        title="Register New Patient (Auto-MRN)"
        onClose={() => {
          setPatientModalError('');
          setPatientModal(false);
        }}
      >
        <form onSubmit={handleCreatePatient} noValidate className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
            <div className="flex items-center gap-1.5 text-slate-700">
              <Sparkles className="w-3.5 h-3.5 text-teal-600 shrink-0" />
              <span>Medical Record Number assigned automatically on submit</span>
            </div>
            <span className="font-mono font-semibold text-[11px] px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200">
              MRN-{String(1001 + patients.length).padStart(5, '0')} (Auto)
            </span>
          </div>

          {patientModalError && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
              {patientModalError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
            <input
              required
              placeholder="e.g. Aarav Sharma"
              value={patientForm.fullName}
              onChange={(e) => setPatientForm({ ...patientForm, fullName: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-slate-700">Date of Birth *</label>
                {computeAgeLabel(patientForm.dateOfBirth) && (
                  <span className="text-[11px] font-medium text-teal-700">
                    {computeAgeLabel(patientForm.dateOfBirth)}
                  </span>
                )}
              </div>
              <input
                type="date"
                required
                value={patientForm.dateOfBirth}
                onChange={(e) => setPatientForm({ ...patientForm, dateOfBirth: e.target.value })}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Gender *</label>
              <select
                value={patientForm.gender}
                onChange={(e) => setPatientForm({ ...patientForm, gender: e.target.value })}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
              >
                <option value="MALE">MALE</option>
                <option value="FEMALE">FEMALE</option>
                <option value="OTHER">OTHER</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Blood Group *</label>
              <select
                value={patientForm.bloodGroup}
                onChange={(e) => setPatientForm({ ...patientForm, bloodGroup: e.target.value })}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
              >
                {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((bg) => (
                  <option key={bg} value={bg}>{bg}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number *</label>
              <input
                type="tel"
                required
                placeholder="+91 98765 43210"
                value={patientForm.phone}
                onChange={(e) => setPatientForm({ ...patientForm, phone: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Address / City *</label>
              <input
                required
                placeholder="Address / City"
                value={patientForm.address}
                onChange={(e) => setPatientForm({ ...patientForm, address: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Allergies <span className="text-slate-400 font-normal">(comma-separated, optional)</span>
            </label>
            <input
              placeholder="e.g. Penicillin, Peanuts, Sulfa"
              value={patientForm.allergies}
              onChange={(e) => setPatientForm({ ...patientForm, allergies: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
            {parseAllergies(patientForm.allergies).length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {parseAllergies(patientForm.allergies).map((tag) => (
                  <span
                    key={tag}
                    className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-medium"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Emergency Contact *</label>
              <input
                required
                placeholder="Contact Name"
                value={patientForm.emergencyName}
                onChange={(e) => setPatientForm({ ...patientForm, emergencyName: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Relation *</label>
              <input
                required
                placeholder="Relation"
                value={patientForm.emergencyRelation}
                onChange={(e) => setPatientForm({ ...patientForm, emergencyRelation: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Emergency Phone *</label>
              <input
                type="tel"
                required
                placeholder="Emergency Phone"
                value={patientForm.emergencyPhone}
                onChange={(e) => setPatientForm({ ...patientForm, emergencyPhone: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submittingPatient}
            className="w-full py-2.5 rounded-xl bg-[#0F2942] hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold"
          >
            {submittingPatient ? 'Registering Patient...' : 'Create Patient Record'}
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
