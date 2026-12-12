import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Ban,
  Calendar,
  CheckCircle2,
  Clock,
  RefreshCw,
  Search,
  Stethoscope,
} from 'lucide-react';
import { apiRequest, formatDate, formatINR } from '../lib/api';
import type { AppointmentRecord, DoctorRecord } from '../lib/types';
import { Modal } from './Modal';
import { StatusBadge } from './StatusBadge';

interface PatientAppointmentsPanelProps {
  appointments: AppointmentRecord[];
  doctors: DoctorRecord[];
  onRefresh: () => Promise<void>;
  defaultVisitType?: 'OPD' | 'FOLLOW_UP' | 'TELEMEDICINE';
}

const SLOTS = ['09:30 AM', '10:30 AM', '11:30 AM', '02:30 PM', '04:00 PM', '05:00 PM'];

function localDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function slotDateTime(date: string, slot: string): string {
  const [clock, period] = slot.split(' ');
  const [rawHours, minutes] = clock.split(':').map(Number);
  const hours = rawHours % 12 + (period === 'PM' ? 12 : 0);
  return new Date(`${date}T${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:00`).toISOString();
}

export function PatientAppointmentsPanel({ appointments, doctors, onRefresh, defaultVisitType = 'OPD' }: PatientAppointmentsPanelProps) {
  const [docSearch, setDocSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [historyTab, setHistoryTab] = useState<'upcoming' | 'completed' | 'cancelled'>('upcoming');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Book Modal
  const [bookDoc, setBookDoc] = useState<DoctorRecord | null>(null);
  const [bookDate, setBookDate] = useState(() => localDateString(new Date()));
  const [bookSlot, setBookSlot] = useState(SLOTS[0]);
  const [bookType, setBookType] = useState<'OPD' | 'FOLLOW_UP' | 'TELEMEDICINE'>(defaultVisitType);
  const [bookReason, setBookReason] = useState('');

  // Reschedule Modal
  const [rescheduleAppt, setRescheduleAppt] = useState<AppointmentRecord | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [rescheduleSlot, setRescheduleSlot] = useState(SLOTS[1]);

  // Cancel Modal
  const [cancelAppt, setCancelAppt] = useState<AppointmentRecord | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const departments = useMemo(() => {
    const set = new Set<string>();
    for (const d of doctors) {
      if (d.departmentId?.name) set.add(d.departmentId.name);
    }
    return Array.from(set);
  }, [doctors]);

  const filteredDoctors = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    return doctors.filter((d) => {
      if (deptFilter !== 'ALL' && d.departmentId?.name !== deptFilter) return false;
      if (q && !`${d.fullName} ${d.specialization} ${d.departmentId?.name ?? ''}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [doctors, docSearch, deptFilter]);

  const categorized = useMemo(() => {
    const upcoming = appointments.filter(
      (a) => a.status === 'SCHEDULED' || a.status === 'CHECKED_IN' || a.status === 'IN_CONSULTATION'
    );
    const completed = appointments.filter((a) => a.status === 'COMPLETED');
    const cancelled = appointments.filter((a) => a.status === 'CANCELLED');
    return { upcoming, completed, cancelled };
  }, [appointments]);

  const activeList =
    historyTab === 'upcoming'
      ? categorized.upcoming
      : historyTab === 'completed'
        ? categorized.completed
        : categorized.cancelled;

  async function handleBook(e: FormEvent) {
    e.preventDefault();
    if (!bookDoc) return;
    setFeedback(null);
    try {
      await apiRequest('/appointments', {
        method: 'POST',
        body: JSON.stringify({
          doctorId: bookDoc._id,
          scheduledAt: slotDateTime(bookDate, bookSlot),
          slotLabel: bookSlot,
          visitType: bookType,
          priority: 'NORMAL',
          reason: bookReason.trim(),
        }),
      });
      setFeedback({ type: 'success', message: `Appointment booked with Dr. ${bookDoc.fullName}.` });
      setBookDoc(null);
      setBookReason('');
      await onRefresh();
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Booking failed' });
    }
  }

  async function handleReschedule(e: FormEvent) {
    e.preventDefault();
    if (!rescheduleAppt) return;
    setFeedback(null);
    try {
      await apiRequest(`/appointments/${rescheduleAppt._id}/reschedule`, {
        method: 'PATCH',
        body: JSON.stringify({
          scheduledAt: slotDateTime(rescheduleDate, rescheduleSlot),
          slotLabel: rescheduleSlot,
        }),
      });
      setFeedback({ type: 'success', message: `Appointment ${rescheduleAppt.tokenNumber} rescheduled.` });
      setRescheduleAppt(null);
      await onRefresh();
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Reschedule failed' });
    }
  }

  async function handleCancel(e: FormEvent) {
    e.preventDefault();
    if (!cancelAppt) return;
    setFeedback(null);
    try {
      await apiRequest(`/appointments/${cancelAppt._id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: cancelReason.trim() }),
      });
      setFeedback({ type: 'success', message: `Appointment ${cancelAppt.tokenNumber} cancelled.` });
      setCancelAppt(null);
      setCancelReason('');
      await onRefresh();
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Cancellation failed' });
    }
  }

  return (
    <div className="space-y-5">
      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            <span>{feedback.message}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="underline">Dismiss</button>
        </div>
      )}

      {/* Doctor Discovery */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Find a Doctor</h3>
            <p className="text-xs text-slate-500">Search by name, specialization, or department</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Search doctors"
                placeholder="Doctor or specialization..."
                value={docSearch}
                onChange={(e) => setDocSearch(e.target.value)}
                className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <select
              aria-label="Filter by department"
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="ALL">All Departments</option>
              {departments.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredDoctors.map((doc) => (
            <div key={doc._id} className="p-4 rounded-xl border border-slate-200 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-teal-100 text-teal-700">
                      <Stethoscope className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-slate-900">Dr. {doc.fullName}</h4>
                      <p className="text-[11px] text-slate-500">{doc.specialization}</p>
                    </div>
                  </div>
                  <StatusBadge value={doc.available ? 'AVAILABLE' : 'INACTIVE'} />
                </div>
                <div className="mt-2.5 text-[11px] text-slate-600 space-y-0.5">
                  <div>{doc.qualification} • {doc.departmentId?.name ?? 'General'}</div>
                  <div>Shift: {doc.shiftLabel} • Fee: {formatINR(doc.consultationFeeMinor)}</div>
                </div>
              </div>
              <button
                type="button"
                disabled={!doc.available}
                onClick={() => setBookDoc(doc)}
                className="w-full py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold disabled:opacity-40"
              >
                Book Appointment
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Appointment History */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">My Appointments</h3>
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            {(['upcoming', 'completed', 'cancelled'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setHistoryTab(t)}
                className={`px-3 py-1 rounded-md text-xs font-semibold capitalize ${
                  historyTab === t ? 'bg-teal-600 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t} ({categorized[t].length})
              </button>
            ))}
          </div>
        </div>

        {activeList.length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">No {historyTab} appointments</p>
        ) : (
          <div className="space-y-2.5">
            {activeList.map((a) => (
              <div key={a._id} className="p-3.5 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-teal-700">{a.tokenNumber}</span>
                    <StatusBadge value={a.status} />
                  </div>
                  <div className="text-xs font-semibold text-slate-900 mt-1">
                    Dr. {a.doctorId?.fullName} ({a.doctorId?.specialization})
                  </div>
                  <div className="text-[11px] text-slate-500 flex items-center gap-3 mt-0.5">
                    <span className="inline-flex items-center gap-1"><Calendar className="w-3 h-3" /> {formatDate(a.scheduledAt)}</span>
                    <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" /> {a.slotLabel}</span>
                    <span>{a.departmentId?.name ?? 'OPD'}</span>
                  </div>
                </div>
                {historyTab === 'upcoming' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setRescheduleAppt(a);
                        setRescheduleDate(localDateString(new Date(a.scheduledAt)));
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <RefreshCw className="w-3 h-3" /> Reschedule
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCancelAppt(a);
                        setCancelReason('');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      <Ban className="w-3 h-3" /> Cancel
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Book Modal */}
      <Modal open={!!bookDoc} title={`Book with Dr. ${bookDoc?.fullName ?? ''}`} onClose={() => setBookDoc(null)}>
        <form onSubmit={handleBook} className="space-y-3">
          <input type="date" required min={localDateString(new Date())} value={bookDate} onChange={(e) => setBookDate(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs" />
          <select value={bookSlot} onChange={(e) => setBookSlot(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white">
            {SLOTS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <select value={bookType} onChange={(e) => setBookType(e.target.value as typeof bookType)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white">
            <option value="OPD">General Consultation</option>
            <option value="FOLLOW_UP">Follow-up</option>
            <option value="TELEMEDICINE">Telemedicine</option>
          </select>
          <textarea required rows={2} placeholder="Reason for visit..." value={bookReason} onChange={(e) => setBookReason(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs" />
          <button type="submit" className="w-full py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold">Confirm Booking</button>
        </form>
      </Modal>

      {/* Reschedule Modal */}
      <Modal open={!!rescheduleAppt} title={`Reschedule ${rescheduleAppt?.tokenNumber ?? ''}`} onClose={() => setRescheduleAppt(null)}>
        <form onSubmit={handleReschedule} className="space-y-3">
          <input type="date" required min={localDateString(new Date())} value={rescheduleDate} onChange={(e) => setRescheduleDate(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs" />
          <select value={rescheduleSlot} onChange={(e) => setRescheduleSlot(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white">
            {SLOTS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <button type="submit" className="w-full py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold">Confirm Reschedule</button>
        </form>
      </Modal>

      {/* Cancel Modal */}
      <Modal open={!!cancelAppt} title={`Cancel ${cancelAppt?.tokenNumber ?? ''}`} onClose={() => setCancelAppt(null)}>
        <form onSubmit={handleCancel} className="space-y-3">
          <textarea required minLength={3} rows={3} placeholder="Reason for cancellation..." value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs" />
          <button type="submit" className="w-full py-2.5 rounded-xl bg-rose-600 text-white text-sm font-semibold">Confirm Cancellation</button>
        </form>
      </Modal>
    </div>
  );
}
