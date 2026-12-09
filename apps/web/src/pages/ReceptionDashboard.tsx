import { useEffect, useState, type FormEvent } from 'react';
import { CalendarPlus, CheckCircle2, Clock, RefreshCw, Search, UserPlus, Users } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { KpiCard } from '../components/KpiCard';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { apiRequest, formatDate, formatINR } from '../lib/api';
import type { AppointmentRecord, DashboardOverview, DoctorRecord, PatientRecord } from '../lib/types';

const QUEUE_STATUS_FILTERS = [
  { value: 'ALL', label: 'All' },
  { value: 'SCHEDULED', label: 'Waiting / Scheduled' },
  { value: 'CHECKED_IN', label: 'Checked-In' },
  { value: 'IN_CONSULTATION', label: 'In Consultation' },
  { value: 'COMPLETED', label: 'Completed' },
] as const;

const PRIORITY_STYLES: Record<string, string> = {
  EMERGENCY: 'bg-rose-100 text-rose-800 border-rose-300 font-semibold',
  STAT: 'bg-rose-100 text-rose-800 border-rose-300 font-semibold',
  URGENT: 'bg-amber-50 text-amber-800 border-amber-300 font-medium',
  ROUTINE: 'bg-slate-100 text-slate-700 border-slate-200',
  NORMAL: 'bg-sky-50 text-sky-700 border-sky-200',
};

function PriorityBadge({ priority }: { priority?: string }) {
  const normalized = (priority ?? 'NORMAL').toUpperCase();
  const classes = PRIORITY_STYLES[normalized] ?? PRIORITY_STYLES.NORMAL;
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] border ${classes}`}>
      {normalized}
    </span>
  );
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
  const [loadingQueue, setLoadingQueue] = useState(true);
  const [refreshingQueue, setRefreshingQueue] = useState(false);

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
    try {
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
    } finally {
      setLoadingQueue(false);
    }
  }

  async function handleRefreshQueue() {
    setRefreshingQueue(true);
    setError('');
    try {
      await load(query);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setRefreshingQueue(false);
    }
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
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Live OPD Token Queue ({statusFilter === 'ALL' ? appointments.length : appointments.filter((a) => a.status === statusFilter).length})
              </h3>
              <p className="text-[11px] text-slate-500">
                Real-time token board with priority triage and front-desk check-in
              </p>
            </div>
            <button
              type="button"
              onClick={handleRefreshQueue}
              disabled={refreshingQueue}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-60 text-xs font-medium text-slate-700"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshingQueue ? 'animate-spin' : ''}`} />
              {refreshingQueue ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 mb-3">
            {QUEUE_STATUS_FILTERS.map((item) => {
              const count =
                item.value === 'ALL'
                  ? appointments.length
                  : appointments.filter((a) => a.status === item.value).length;
              const active = statusFilter === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setStatusFilter(item.value)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
                    active
                      ? 'bg-[#0F2942] text-white border-[#0F2942]'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <span>{item.label}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-700'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {(() => {
            const filteredQueue =
              statusFilter === 'ALL'
                ? appointments
                : appointments.filter((a) => a.status === statusFilter);

            if (loadingQueue && appointments.length === 0) {
              return (
                <div className="space-y-2.5 py-2" aria-label="Loading OPD queue">
                  {[0, 1, 2, 3].map((row) => (
                    <div
                      key={row}
                      className="h-12 rounded-lg bg-slate-100 animate-pulse border border-slate-200/60"
                    />
                  ))}
                </div>
              );
            }

            if (filteredQueue.length === 0) {
              return (
                <div className="py-10 px-4 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
                  <Clock className="w-7 h-7 text-slate-400 mx-auto mb-2" />
                  <p className="text-xs font-semibold text-slate-700">
                    No appointments in this queue view
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {statusFilter === 'ALL'
                      ? 'Book a new OPD or emergency appointment to issue a token.'
                      : 'Try switching status filters or refreshing the queue.'}
                  </p>
                  {statusFilter !== 'ALL' && (
                    <button
                      type="button"
                      onClick={() => setStatusFilter('ALL')}
                      className="mt-3 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Show All Tokens
                    </button>
                  )}
                </div>
              );
            }

            return (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 uppercase">
                      <th className="py-2 pr-3">Token</th>
                      <th className="py-2 pr-3">Patient</th>
                      <th className="py-2 pr-3">Doctor / Dept</th>
                      <th className="py-2 pr-3">Time</th>
                      <th className="py-2 pr-3">Priority</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredQueue.map((a) => (
                      <tr key={a._id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 pr-3">
                          <div className="font-mono font-semibold text-slate-900">{a.tokenNumber}</div>
                          <div className="text-[10px] text-slate-400 uppercase">{a.visitType}</div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className="font-semibold text-slate-900">{a.patientId?.fullName ?? '—'}</div>
                          <div className="text-[11px] font-mono text-slate-500">{a.patientId?.mrn ?? '—'}</div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className="text-slate-800">{a.doctorId?.fullName ?? '—'}</div>
                          <div className="text-[11px] text-slate-500">
                            {a.departmentId?.name ?? a.doctorId?.specialization ?? 'General'}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 whitespace-nowrap">
                          <div className="text-slate-800 font-medium">{a.slotLabel}</div>
                          <div className="text-[11px] text-slate-500">{formatDate(a.scheduledAt)}</div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <PriorityBadge priority={a.priority} />
                        </td>
                        <td className="py-2.5 pr-3">
                          <StatusBadge value={a.status} />
                        </td>
                        <td className="py-2.5 text-right space-x-1.5 whitespace-nowrap">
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
            );
          })()}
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
