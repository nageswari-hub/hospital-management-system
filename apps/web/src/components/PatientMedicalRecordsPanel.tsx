import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Clock, FileText, HeartPulse, Search, Stethoscope } from 'lucide-react';
import { apiRequest, formatDate, formatDateTime } from '../lib/api';
import type { PatientRecord } from '../lib/types';
import { StatusBadge } from './StatusBadge';

interface ConsultationItem {
  _id: string;
  doctorId?: { fullName?: string; specialization?: string };
  diagnosis?: string;
  notes?: string;
  treatmentPlan?: string;
  createdAt: string;
}

interface TimelineEvent {
  id: string;
  type: 'CONSULTATION' | 'LAB' | 'PRESCRIPTION';
  title: string;
  detail: string;
  date: string;
}

interface RecordsData {
  patient: PatientRecord;
  consultations: ConsultationItem[];
  timeline: TimelineEvent[];
}

export function PatientMedicalRecordsPanel() {
  const [data, setData] = useState<RecordsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [timelineType, setTimelineType] = useState<'ALL' | 'CONSULTATION' | 'LAB' | 'PRESCRIPTION'>('ALL');

  useEffect(() => {
    setLoading(true);
    apiRequest<RecordsData>('/patients/my-records')
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load medical records'))
      .finally(() => setLoading(false));
  }, []);

  const filteredConsultations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.consultations ?? []).filter((c) => {
      if (!q) return true;
      const hay = `${c.diagnosis ?? ''} ${c.notes ?? ''} ${c.doctorId?.fullName ?? ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [data?.consultations, search]);

  const filteredTimeline = useMemo(
    () => (data?.timeline ?? []).filter((t) => timelineType === 'ALL' || t.type === timelineType),
    [data?.timeline, timelineType]
  );

  if (loading) return <p className="text-xs text-slate-400 py-8 text-center">Loading medical records...</p>;
  if (error) {
    return (
      <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 flex items-center gap-2">
        <AlertCircle className="w-4 h-4 shrink-0" />
        <span>{error}</span>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Overview */}
      {data?.patient && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-teal-100 text-teal-700">
              <HeartPulse className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">{data.patient.fullName} ({data.patient.mrn})</h3>
              <p className="text-xs text-slate-500">
                Blood Group: {data.patient.bloodGroup} • Allergies: {data.patient.allergies?.length ? data.patient.allergies.join(', ') : 'None'}
              </p>
            </div>
          </div>
          <div className="text-xs font-semibold text-slate-700">
            Total Consultations: <span className="text-teal-700">{data.consultations.length}</span>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Consultation History */}
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Stethoscope className="w-4 h-4 text-teal-600" />
              <h4 className="text-sm font-semibold text-slate-900">Consultation & Diagnosis History</h4>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Search consultations"
                placeholder="Search diagnosis or doctor..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
            </div>
          </div>

          {filteredConsultations.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No consultation records found</p>
          ) : (
            <div className="space-y-3">
              {filteredConsultations.map((c) => (
                <div key={c._id} className="p-3.5 rounded-xl border border-slate-200 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900">{c.diagnosis || 'Clinical Consultation'}</span>
                    <span className="text-[11px] text-slate-400">{formatDate(c.createdAt)}</span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Dr. {c.doctorId?.fullName ?? 'Attending Physician'} ({c.doctorId?.specialization ?? 'General'})
                  </div>
                  {c.notes && <p className="text-slate-600 pt-1">{c.notes}</p>}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Chronological Medical Timeline */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-purple-600" />
              <h4 className="text-sm font-semibold text-slate-900">Medical Timeline</h4>
            </div>
            <select
              aria-label="Filter timeline"
              value={timelineType}
              onChange={(e) => setTimelineType(e.target.value as 'ALL' | 'CONSULTATION' | 'LAB' | 'PRESCRIPTION')}
              className="px-2 py-1 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="ALL">All</option>
              <option value="CONSULTATION">Consultations</option>
              <option value="LAB">Lab Reports</option>
              <option value="PRESCRIPTION">Prescriptions</option>
            </select>
          </div>

          {filteredTimeline.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No timeline events</p>
          ) : (
            <div className="space-y-2.5 text-xs">
              {filteredTimeline.map((ev) => (
                <div key={ev.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-teal-600" /> {ev.title}
                    </span>
                    <StatusBadge value={ev.type} />
                  </div>
                  <p className="text-[11px] text-slate-600">{ev.detail}</p>
                  <p className="text-[10px] text-slate-400">{formatDateTime(ev.date)}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
