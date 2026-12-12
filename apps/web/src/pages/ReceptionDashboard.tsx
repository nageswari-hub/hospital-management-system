
import { useEffect, useState, type FormEvent } from 'react';
import {
  CalendarPlus,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';

import { AppShell } from '../components/AppShell';
import { KpiCard } from '../components/KpiCard';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { apiRequest, formatDate, formatINR } from '../lib/api';

import type {
  AppointmentRecord,
  DashboardOverview,
  DoctorRecord,
  PatientRecord,
} from '../lib/types';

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
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] border ${classes}`}
    >
      {normalized}
    </span>
  );
}

const INITIAL_PATIENT_FORM = {
  fullName: '',
  dateOfBirth: '',
  gender: '',
  bloodGroup: '',
  phone: '',
  allergies: '',
  address: '',
  emergencyName: '',
  emergencyRelation: '',
  emergencyPhone: '',
};

function computeAgeLabel(dateOfBirth: string): string {
  if (!dateOfBirth) return '';

  const [year, month, day] = dateOfBirth.split('-').map(Number);
  const dob = new Date(year, month - 1, day);
  if (
    Number.isNaN(dob.getTime()) ||
    dob.getFullYear() !== year ||
    dob.getMonth() !== month - 1 ||
    dob.getDate() !== day
  ) {
    return '';
  }

  const today = new Date();

  let age = today.getFullYear() - dob.getFullYear();
  const monthDiff = today.getMonth() - dob.getMonth();

  if (
    monthDiff < 0 ||
    (monthDiff === 0 && today.getDate() < dob.getDate())
  ) {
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

  return (
    /^[+\d\s()-]{7,20}$/.test(trimmed) &&
    digits.length >= 7 &&
    digits.length <= 15
  );
}

function getLocalDateTimeInputValue(date: Date): string {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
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

  const [loadingQueue, setLoadingQueue] = useState(true);
  const [refreshingQueue, setRefreshingQueue] = useState(false);
  const [submittingPatient, setSubmittingPatient] = useState(false);
  const [submittingAppointment, setSubmittingAppointment] = useState(false);

  const [registeredBanner, setRegisteredBanner] = useState<{
    fullName: string;
    mrn: string;
  } | null>(null);

  const [actionRow, setActionRow] = useState<{
    id: string;
    type: 'check_in' | 'cancel';
  } | null>(null);

  const [queueNotice, setQueueNotice] = useState<{
    tokenNumber: string;
    message: string;
  } | null>(null);

  const [patientForm, setPatientForm] = useState(INITIAL_PATIENT_FORM);

  const [apptForm, setApptForm] = useState({
    patientId: '',
    doctorId: '',
    scheduledAt: getLocalDateTimeInputValue(new Date(Date.now() + 60 * 60_000)),
    visitType: 'OPD',
    priority: 'NORMAL',
    reason: '',
  });

  async function load(q = '') {
    try {
      const [ov, pts, docs, appts] = await Promise.all([
        apiRequest<DashboardOverview>('/dashboard/overview'),
        apiRequest<PatientRecord[]>(
          `/patients${q ? `?q=${encodeURIComponent(q)}` : ''}`
        ),
        apiRequest<DoctorRecord[]>('/admin/doctors'),
        apiRequest<AppointmentRecord[]>('/appointments'),
      ]);

      setOverview(ov);
      setPatients(pts);
      setDoctors(docs);
      setAppointments(appts);

      setApptForm((previous) => ({
        ...previous,
        patientId:
          previous.patientId || pts[0]?._id || '',
        doctorId:
          previous.doctorId || docs[0]?._id || '',
      }));
    } finally {
      setLoadingQueue(false);
    }
  }

  useEffect(() => {
    load().catch((err) => setError((err as Error).message));
  }, []);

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

  async function handleCreatePatient(e: FormEvent<HTMLFormElement>) {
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

    if (
      emergencyName.length < 2 ||
      emergencyRelation.length < 2 ||
      !isValidPhone(emergencyPhone)
    ) {
      setPatientModalError(
        'Please provide a valid emergency contact name, relation, and phone number.'
      );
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

      setRegisteredBanner({
        fullName: created.fullName,
        mrn: created.mrn,
      });

      setPatientForm(INITIAL_PATIENT_FORM);
      setPatientModal(false);

      await load(query);
    } catch (err) {
      setPatientModalError((err as Error).message);
    } finally {
      setSubmittingPatient(false);
    }
  }

  async function handleCheckIn(appt: AppointmentRecord) {
    if (actionRow?.id === appt._id) return;

    setError('');
    setQueueNotice(null);
    setActionRow({ id: appt._id, type: 'check_in' });

    try {
      const updated = await apiRequest<AppointmentRecord>(
        `/appointments/${appt._id}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: 'CHECKED_IN' }),
        }
      );

      const tokenNumber = updated?.tokenNumber || appt.tokenNumber;

      setQueueNotice({
        tokenNumber,
        message: `${
          appt.patientId?.fullName
            ? `${appt.patientId.fullName} checked in`
            : 'Patient checked in'
        } — Token`,
      });

      await load(query);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setActionRow(null);
    }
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

  async function handleToggleDoctorAvailability(id: string) {
    try {
      await apiRequest(`/admin/doctors/${id}/availability`, {
        method: 'PATCH',
      });

      await load(query);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function handleBookAppointment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');

    if (!apptForm.patientId || !apptForm.doctorId) {
      setError('Please select both a patient and a doctor.');
      return;
    }

    setSubmittingAppointment(true);
    try {
      const scheduledAt = new Date(apptForm.scheduledAt);
      if (Number.isNaN(scheduledAt.getTime()) || scheduledAt.getTime() <= Date.now()) {
        setError('Choose an appointment date and time in the future.');
        return;
      }
      const created = await apiRequest<AppointmentRecord>(
        '/appointments',
        {
          method: 'POST',
          body: JSON.stringify({
            ...apptForm,
            scheduledAt: scheduledAt.toISOString(),
            slotLabel: scheduledAt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }),
          }),
        }
      );

      if (created?.tokenNumber) {
        setQueueNotice({
          tokenNumber: created.tokenNumber,
          message: `Appointment booked${
            created.patientId?.fullName
              ? ` for ${created.patientId.fullName}`
              : ''
          } — generated token`,
        });
      }

      setApptModal(false);

      setApptForm((previous) => ({
        ...previous,
        reason: '',
      }));

      await load(query);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmittingAppointment(false);
    }
  }

  const filteredQueue =
    statusFilter === 'ALL'
      ? appointments
      : appointments.filter((a) => a.status === statusFilter);

  const filteredPatients =
    careFilter === 'ALL'
      ? patients
      : patients.filter((patient) => patient.careStatus === careFilter);

  return (
    <AppShell
      title="Front Desk, Reception & OPD Dashboard"
      subtitle="Patient MRN registration, OPD token queue, check-in desk & doctor availability"
      dbStatus={overview?.dbStatus}
    >
      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center justify-between">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError('')}
            className="font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {registeredBanner && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              Registered{' '}
              <span className="font-semibold">
                {registeredBanner.fullName}
              </span>{' '}
              with Auto-MRN{' '}
              <span className="font-mono font-bold px-1.5 py-0.5 rounded bg-emerald-100 border border-emerald-300">
                {registeredBanner.mrn}
              </span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => setRegisteredBanner(null)}
            className="font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard
          title="Total Registered Patients"
          value={patients.length}
          icon={Users}
          tone="navy"
        />

        <KpiCard
          title="Checked-In Queue"
          value={
            appointments.filter(
              (appointment) => appointment.status === 'CHECKED_IN'
            ).length
          }
          icon={CheckCircle2}
          tone="teal"
        />

        <KpiCard
          title="On-Duty Consultants"
          value={doctors.length}
          icon={CalendarPlus}
          tone="indigo"
        />
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />

          <input
            placeholder="Search patient by name, MRN, or phone..."
            value={query}
            onChange={(event) => {
              const value = event.target.value;
              setQuery(value);
              load(value).catch((err) => setError((err as Error).message));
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
            <UserPlus className="w-4 h-4" />
            Register Patient
          </button>

          <button
            type="button"
            onClick={() => setApptModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
          >
            <CalendarPlus className="w-4 h-4" />
            Book Appointment
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Live OPD Token Queue ({filteredQueue.length})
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
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  refreshingQueue ? 'animate-spin' : ''
                }`}
              />
              {refreshingQueue ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 mb-3">
            {QUEUE_STATUS_FILTERS.map((item) => {
              const count =
                item.value === 'ALL'
                  ? appointments.length
                  : appointments.filter(
                      (a) => a.status === item.value
                    ).length;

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
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-200/80 text-slate-700'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {queueNotice && (
            <div
              role="status"
              aria-live="polite"
              className="mb-3 p-2.5 rounded-xl bg-teal-50 border border-teal-200 text-teal-800 text-xs flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                <span>
                  {queueNotice.message}{' '}
                  <span className="font-mono font-bold px-1.5 py-0.5 rounded bg-teal-100 border border-teal-300">
                    {queueNotice.tokenNumber}
                  </span>
                </span>
              </div>

              <button
                type="button"
                onClick={() => setQueueNotice(null)}
                className="font-semibold underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {loadingQueue && appointments.length === 0 ? (
            <div className="space-y-2.5 py-2" aria-label="Loading OPD queue">
              {[0, 1, 2, 3].map((row) => (
                <div
                  key={row}
                  className="h-12 rounded-lg bg-slate-100 animate-pulse border border-slate-200/60"
                />
              ))}
            </div>
          ) : filteredQueue.length === 0 ? (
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
          ) : (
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
                  {filteredQueue.map((appointment) => (
                    <tr
                      key={appointment._id}
                      className="hover:bg-slate-50/70"
                    >
                      <td className="py-2.5 pr-3">
                        <div className="font-mono font-semibold text-slate-900">
                          {appointment.tokenNumber}
                        </div>
                        <div className="text-[10px] text-slate-400 uppercase">
                          {appointment.visitType}
                        </div>
                      </td>

                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-slate-900">
                          {appointment.patientId?.fullName ?? '—'}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {appointment.patientId?.mrn ?? '—'}
                        </div>
                      </td>

                      <td className="py-2.5 pr-3">
                        <div className="text-slate-800">
                          {appointment.doctorId?.fullName ?? '—'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {appointment.departmentId?.name ??
                            appointment.doctorId?.specialization ??
                            'General'}
                        </div>
                      </td>

                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <div className="text-slate-800 font-medium">
                          {appointment.slotLabel}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {formatDate(appointment.scheduledAt)}
                        </div>
                      </td>

                      <td className="py-2.5 pr-3">
                        <PriorityBadge priority={appointment.priority} />
                      </td>

                      <td className="py-2.5 pr-3">
                        <StatusBadge value={appointment.status} />
                      </td>

                      <td className="py-2.5 text-right space-x-1.5 whitespace-nowrap">
                        {appointment.status === 'SCHEDULED' && (
                          <>
                            <button
                              type="button"
                              disabled={actionRow?.id === appointment._id}
                              onClick={() => handleCheckIn(appointment)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-[11px] font-medium"
                            >
                              {actionRow?.id === appointment._id &&
                                actionRow.type === 'check_in' && (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                )}

                              {actionRow?.id === appointment._id &&
                              actionRow.type === 'check_in'
                                ? 'Checking In...'
                                : 'Check In'}
                            </button>

                            <button
                              type="button"
                              disabled={actionRow?.id === appointment._id}
                              onClick={() =>
                                handleCancelAppointment(appointment)
                              }
                              className="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 disabled:opacity-60 disabled:cursor-not-allowed text-[11px] font-medium"
                            >
                              {actionRow?.id === appointment._id &&
                              actionRow.type === 'cancel'
                                ? 'Cancelling...'
                                : 'Cancel'}
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Patient Directory ({filteredPatients.length})
            </h3>

            <select
              aria-label="Filter patients by care status"
              value={careFilter}
              onChange={(event) => setCareFilter(event.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700"
            >
              <option value="ALL">All Care Types</option>
              <option value="OPD">OPD</option>
              <option value="IPD">IPD</option>
              <option value="DISCHARGED">DISCHARGED</option>
            </select>
          </div>

          <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
            {filteredPatients.map((patient) => (
              <div
                key={patient._id}
                className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2"
              >
                <div>
                  <div className="text-xs font-semibold text-slate-900">
                    {patient.fullName}{' '}
                    <span className="font-mono text-slate-500">
                      ({patient.mrn})
                    </span>
                  </div>

                  <div className="text-[11px] text-slate-500">
                    {patient.gender} • {patient.bloodGroup} • {patient.phone}
                  </div>
                </div>

                <StatusBadge value={patient.careStatus} />
              </div>
            ))}

            {filteredPatients.length === 0 && (
              <p className="text-center text-xs text-slate-500 py-6">
                No patients found.
              </p>
            )}
          </div>

          <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wider mt-5 mb-2">
            Doctor Fee Schedule
          </h4>

          <div className="space-y-2">
            {doctors.map((doctor) => (
              <div
                key={doctor._id}
                className="flex items-center justify-between text-xs p-2.5 rounded-lg bg-slate-50"
              >
                <div>
                  <div className="font-semibold text-slate-900">
                    {doctor.fullName}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {doctor.departmentId?.name} • {doctor.shiftLabel}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="font-semibold text-teal-700">
                    {formatINR(doctor.consultationFeeMinor)}
                  </span>

                  <button
                    type="button"
                    onClick={() =>
                      handleToggleDoctorAvailability(doctor._id)
                    }
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                      doctor.available
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-200 text-slate-600 border-slate-300'
                    }`}
                  >
                    {doctor.available ? 'Available' : 'On Leave'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <Modal
        open={patientModal}
        title="Register New Patient (Auto-MRN)"
        onClose={() => {
          setPatientModalError('');
          setPatientModal(false);
        }}
      >
        <form
          onSubmit={handleCreatePatient}
          noValidate
          className="space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
            <div className="flex items-center gap-1.5 text-slate-700">
              <Sparkles className="w-3.5 h-3.5 text-teal-600 shrink-0" />
              <span>
                Medical Record Number assigned automatically on submit
              </span>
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
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Full Name *
            </label>

            <input
              required
              placeholder="e.g. Aarav Sharma"
              value={patientForm.fullName}
              onChange={(event) =>
                setPatientForm({
                  ...patientForm,
                  fullName: event.target.value,
                })
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-slate-700">
                  Date of Birth *
                </label>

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
                onChange={(event) =>
                  setPatientForm({
                    ...patientForm,
                    dateOfBirth: event.target.value,
                  })
                }
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Gender *
              </label>

              <select
                required
                value={patientForm.gender}
                onChange={(event) =>
                  setPatientForm({
                    ...patientForm,
                    gender: event.target.value,
                  })
                }
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
              >
                <option value="" disabled>Select gender</option>
                <option value="MALE">MALE</option>
                <option value="FEMALE">FEMALE</option>
                <option value="OTHER">OTHER</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Blood Group *
              </label>

              <select
                required
                value={patientForm.bloodGroup}
                onChange={(event) =>
                  setPatientForm({
                    ...patientForm,
                    bloodGroup: event.target.value,
                  })
                }
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
              >
                <option value="" disabled>Select blood group</option>
                {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map(
                  (bloodGroup) => (
                    <option key={bloodGroup} value={bloodGroup}>
                      {bloodGroup}
                    </option>
                  )
                )}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Phone Number *
              </label>

              <input
                type="tel"
                required
                placeholder="+91 98765 43210"
                value={patientForm.phone}
                onChange={(event) =>
                  setPatientForm({
                    ...patientForm,
                    phone: event.target.value,
                  })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Address / City *
              </label>

              <input
                required
                placeholder="Address / City"
                value={patientForm.address}
                onChange={(event) =>
                  setPatientForm({
                    ...patientForm,
                    address: event.target.value,
                  })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Allergies{' '}
              <span className="text-slate-400 font-normal">
                (comma-separated, optional)
              </span>
            </label>

            <input
              placeholder="e.g. Penicillin, Peanuts, Sulfa"
              value={patientForm.allergies}
              onChange={(event) =>
                setPatientForm({
                  ...patientForm,
                  allergies: event.target.value,
                })
              }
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
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Emergency Contact *
              </label>

              <input
                required
                placeholder="Contact Name"
                value={patientForm.emergencyName}
                onChange={(event) =>
                  setPatientForm({
                    ...patientForm,
                    emergencyName: event.target.value,
                  })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Relation *
              </label>

              <input
                required
                placeholder="Relation"
                value={patientForm.emergencyRelation}
                onChange={(event) =>
                  setPatientForm({
                    ...patientForm,
                    emergencyRelation: event.target.value,
                  })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Emergency Phone *
              </label>

              <input
                type="tel"
                required
                placeholder="Emergency Phone"
                value={patientForm.emergencyPhone}
                onChange={(event) =>
                  setPatientForm({
                    ...patientForm,
                    emergencyPhone: event.target.value,
                  })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submittingPatient}
            className="w-full py-2.5 rounded-xl bg-[#0F2942] hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold"
          >
            {submittingPatient
              ? 'Registering Patient...'
              : 'Create Patient Record'}
          </button>
        </form>
      </Modal>

      <Modal
        open={apptModal}
        title="Book OPD / Emergency Appointment"
        onClose={() => setApptModal(false)}
      >
        <form onSubmit={handleBookAppointment} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Patient
            </label>

            <select
              required
              value={apptForm.patientId}
              onChange={(event) =>
                setApptForm({
                  ...apptForm,
                  patientId: event.target.value,
                })
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            >
              <option value="">Select Patient</option>

              {patients.map((patient) => (
                <option key={patient._id} value={patient._id}>
                  {patient.fullName} ({patient.mrn})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Doctor
            </label>

            <select
              required
              value={apptForm.doctorId}
              onChange={(event) =>
                setApptForm({
                  ...apptForm,
                  doctorId: event.target.value,
                })
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            >
              <option value="">Select Doctor</option>

              {doctors.map((doctor) => (
                <option
                  key={doctor._id}
                  value={doctor._id}
                  disabled={!doctor.available}
                >
                  {doctor.fullName} — {doctor.specialization}
                  {!doctor.available ? ' (On Leave)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Appointment date and time</label>
            <input
              type="datetime-local"
              min={getLocalDateTimeInputValue(new Date(Date.now() + 60_000))}
              required
              value={apptForm.scheduledAt}
              onChange={(event) =>
                setApptForm({
                  ...apptForm,
                  scheduledAt: event.target.value,
                })
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={apptForm.visitType}
              onChange={(event) =>
                setApptForm({
                  ...apptForm,
                  visitType: event.target.value,
                })
              }
              className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
            >
              <option value="OPD">OPD</option>
              <option value="FOLLOW_UP">FOLLOW_UP</option>
              <option value="EMERGENCY">EMERGENCY</option>
            </select>

            <select
              value={apptForm.priority}
              onChange={(event) =>
                setApptForm({
                  ...apptForm,
                  priority: event.target.value,
                })
              }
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
            onChange={(event) =>
              setApptForm({
                ...apptForm,
                reason: event.target.value,
              })
            }
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />

          <button
            type="submit"
            disabled={submittingAppointment}
            className="w-full py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold disabled:opacity-60"
          >
            {submittingAppointment ? 'Scheduling...' : 'Generate Token & Schedule'}
          </button>
        </form>
      </Modal>
    </AppShell>
  );
}
