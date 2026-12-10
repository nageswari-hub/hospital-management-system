import { useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  AlertTriangle,
  BedDouble,
  CheckCircle2,
  Gauge,
  HeartPulse,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  Search,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { KpiCard } from '../components/KpiCard';
import { Modal } from '../components/Modal';
import { apiRequest, formatDateTime, formatINR } from '../lib/api';
import type {
  DashboardOverview,
  PatientRecord,
  VitalRecordItem,
  WardBedRecord,
} from '../lib/types';

const WARD_FILTER_TABS = [
  { value: 'ALL', label: 'All' },
  { value: 'ICU', label: 'ICU' },
  { value: 'GENERAL', label: 'General' },
  { value: 'PRIVATE', label: 'Private' },
  { value: 'MATERNITY', label: 'Maternity' },
] as const;

const BED_CARD_STYLES: Record<
  string,
  { card: string; dot: string; statusBadge: string }
> = {
  AVAILABLE: {
    card: 'bg-emerald-50/50 border-emerald-200',
    dot: 'bg-emerald-500',
    statusBadge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  OCCUPIED: {
    card: 'bg-rose-50/50 border-rose-200',
    dot: 'bg-rose-500',
    statusBadge: 'bg-rose-100 text-rose-800 border-rose-200',
  },
  RESERVED: {
    card: 'bg-amber-50/60 border-amber-200',
    dot: 'bg-amber-500',
    statusBadge: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  MAINTENANCE: {
    card: 'bg-slate-100/80 border-slate-300',
    dot: 'bg-slate-500',
    statusBadge: 'bg-slate-200 text-slate-700 border-slate-300',
  },
};

const WARD_TYPE_BADGES: Record<string, string> = {
  ICU: 'bg-rose-50 text-rose-700 border-rose-200',
  GENERAL: 'bg-sky-50 text-sky-700 border-sky-200',
  PRIVATE: 'bg-violet-50 text-violet-700 border-violet-200',
  MATERNITY: 'bg-pink-50 text-pink-700 border-pink-200',
  PEDIATRICS: 'bg-teal-50 text-teal-700 border-teal-200',
  EMERGENCY: 'bg-orange-50 text-orange-700 border-orange-200',
};

const VITAL_RANGES = {
  systolicBP: { min: 50, max: 260, label: 'Systolic BP (50–260 mmHg)' },
  diastolicBP: { min: 30, max: 160, label: 'Diastolic BP (30–160 mmHg)' },
  heartRate: { min: 25, max: 240, label: 'Heart Rate (25–240 bpm)' },
  spo2: { min: 50, max: 100, label: 'SpO2 (50–100%)' },
  temperature: { min: 30, max: 45, label: 'Temperature (30–45 °C)' },
  respiratoryRate: {
    min: 5,
    max: 60,
    label: 'Respiratory Rate (5–60 /min)',
  },
} as const;

interface VitalFormState {
  patientId: string;
  systolicBP: string;
  diastolicBP: string;
  heartRate: string;
  spo2: string;
  temperature: string;
  respiratoryRate: string;
  notes: string;
}

const DEFAULT_VITAL_FORM: Omit<VitalFormState, 'patientId'> = {
  systolicBP: '120',
  diastolicBP: '80',
  heartRate: '76',
  spo2: '98',
  temperature: '36.8',
  respiratoryRate: '16',
  notes: '',
};

function validateVitalRange(
  raw: string,
  spec: { min: number; max: number; label: string },
): string | null {
  if (raw.trim() === '') return `${spec.label} is required.`;

  const num = Number(raw);

  if (!Number.isFinite(num) || num < spec.min || num > spec.max) {
    return `${spec.label} must be between ${spec.min} and ${spec.max}.`;
  }

  return null;
}

type VitalRecordResponse = VitalRecordItem & {
  systolicBP?: number;
  diastolicBP?: number;
  temperature?: number;
  recordedAt?: string;
  recordedBy?: { _id: string; fullName?: string; role?: string } | string;
};

export function NurseDashboard() {
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [beds, setBeds] = useState<WardBedRecord[]>([]);
  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [vitals, setVitals] = useState<VitalRecordItem[]>([]);
  const [wardFilter, setWardFilter] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [loadingVitals, setLoadingVitals] = useState(true);
  const [refreshingVitals, setRefreshingVitals] = useState(false);
  const [vitalsSearch, setVitalsSearch] = useState('');
  const [vitalsError, setVitalsError] = useState('');

  const [admitBed, setAdmitBed] = useState<WardBedRecord | null>(null);
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [admitPatientSearch, setAdmitPatientSearch] = useState('');
  const [assignedNurseName, setAssignedNurseName] = useState('');
  const [admitting, setAdmitting] = useState(false);
  const [admitError, setAdmitError] = useState('');

  const [dischargeBed, setDischargeBed] = useState<WardBedRecord | null>(null);
  const [dischargingBedId, setDischargingBedId] = useState<string | null>(null);
  const [dischargeError, setDischargeError] = useState('');

  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [vitalModal, setVitalModal] = useState(false);
  const [vitalBedContext, setVitalBedContext] = useState<string | null>(null);
  const [savingVitals, setSavingVitals] = useState(false);
  const [vitalError, setVitalError] = useState('');
  const [vitalSuccess, setVitalSuccess] = useState('');
  const [vitalForm, setVitalForm] = useState<VitalFormState>({
    patientId: '',
    ...DEFAULT_VITAL_FORM,
  });

  async function load() {
    try {
      const [ov, bedRecords, patientRecords, vitalRecords] = await Promise.all([
        apiRequest<DashboardOverview>('/dashboard/overview'),
        apiRequest<WardBedRecord[]>('/wards/beds'),
        apiRequest<PatientRecord[]>('/patients'),
        apiRequest<VitalRecordItem[]>('/wards/vitals'),
      ]);

      setOverview(ov);
      setBeds(bedRecords);
      setPatients(patientRecords);
      setVitals(vitalRecords);

      if (patientRecords.length > 0) {
        setSelectedPatientId((prev) => prev || patientRecords[0]._id);
        setVitalForm((prev) => ({
          ...prev,
          patientId: prev.patientId || patientRecords[0]._id,
        }));
      }
    } finally {
      setLoading(false);
      setLoadingVitals(false);
    }
  }

  async function handleRefreshVitals() {
    setRefreshingVitals(true);
    setVitalsError('');

    try {
      await load();
    } catch (err) {
      setVitalsError((err as Error).message || 'Failed to refresh vitals.');
    } finally {
      setRefreshingVitals(false);
    }
  }

  useEffect(() => {
    load().catch((err) => {
      const message = (err as Error).message || 'Failed to load dashboard.';
      setError(message);
      setVitalsError(message);
    });
  }, []);

  function openAdmitModal(bed: WardBedRecord) {
    setAdmitError('');
    setAdmitPatientSearch('');
    setAssignedNurseName('');
    setAdmitBed(bed);
  }

  function closeAdmitModal() {
    if (admitting) return;

    setAdmitError('');
    setAdmitPatientSearch('');
    setAssignedNurseName('');
    setAdmitBed(null);
  }

  const normalizedAdmitSearch = admitPatientSearch.trim().toLowerCase();

  const filteredAdmitPatients = normalizedAdmitSearch
    ? patients.filter(
        (patient) =>
          patient.fullName.toLowerCase().includes(normalizedAdmitSearch) ||
          patient.mrn.toLowerCase().includes(normalizedAdmitSearch) ||
          patient.phone.toLowerCase().includes(normalizedAdmitSearch),
      )
    : patients;

  const resolvedAdmitPatientId = filteredAdmitPatients.some(
    (patient) => patient._id === selectedPatientId,
  )
    ? selectedPatientId
    : filteredAdmitPatients[0]?._id ?? '';

  async function handleAdmit(e: FormEvent) {
    e.preventDefault();

    if (!admitBed || admitting) return;

    if (!resolvedAdmitPatientId) {
      setAdmitError('Please select a patient to admit.');
      return;
    }

    setAdmitError('');
    setAdmitting(true);

    try {
      const payload: { patientId: string; assignedNurseName?: string } = {
        patientId: resolvedAdmitPatientId,
      };
      const trimmedNurse = assignedNurseName.trim();

      if (trimmedNurse) {
        payload.assignedNurseName = trimmedNurse;
      }

      await apiRequest(`/wards/beds/${admitBed._id}/admit`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      setAdmitBed(null);
      setAdmitPatientSearch('');
      setAssignedNurseName('');
      await load();
    } catch (err) {
      setAdmitError(
        (err as Error).message || 'Failed to admit patient to bed.',
      );
    } finally {
      setAdmitting(false);
    }
  }

  async function handleDischarge(bed: WardBedRecord) {
    if (dischargingBedId) return;

    setDischargeError('');
    setBanner(null);
    setDischargingBedId(bed._id);

    try {
      await apiRequest(`/wards/beds/${bed._id}/discharge`, {
        method: 'POST',
      });

      const patientLabel = bed.currentPatientId?.fullName
        ? `${bed.currentPatientId.fullName} (${bed.currentPatientId.mrn})`
        : 'patient';

      setDischargeBed(null);
      await load();

      setBanner({
        type: 'success',
        message: `Discharged ${patientLabel} from ${bed.bedCode} — bed is now AVAILABLE.`,
      });
    } catch (err) {
      const message = (err as Error).message || 'Failed to discharge bed.';
      setDischargeError(message);
      setBanner({ type: 'error', message });
    } finally {
      setDischargingBedId(null);
    }
  }

  function openVitalsModal(patientId?: string, bedCode?: string) {
    setVitalError('');
    setVitalSuccess('');
    setVitalBedContext(bedCode ?? null);
    setVitalForm({
      patientId: patientId || vitalForm.patientId || patients[0]?._id || '',
      ...DEFAULT_VITAL_FORM,
    });
    setVitalModal(true);
  }

  function closeVitalsModal() {
    if (savingVitals) return;

    setVitalError('');
    setVitalBedContext(null);
    setVitalModal(false);
  }

  async function handleRecordVitals(e: FormEvent) {
    e.preventDefault();

    if (savingVitals) return;

    setVitalError('');
    setVitalSuccess('');

    if (!vitalForm.patientId.trim()) {
      setVitalError('Please select a patient.');
      return;
    }

    const checks: (string | null)[] = [
      validateVitalRange(vitalForm.systolicBP, VITAL_RANGES.systolicBP),
      validateVitalRange(vitalForm.diastolicBP, VITAL_RANGES.diastolicBP),
      validateVitalRange(vitalForm.heartRate, VITAL_RANGES.heartRate),
      validateVitalRange(vitalForm.spo2, VITAL_RANGES.spo2),
      validateVitalRange(vitalForm.temperature, VITAL_RANGES.temperature),
    ];

    if (vitalForm.respiratoryRate.trim() !== '') {
      checks.push(
        validateVitalRange(
          vitalForm.respiratoryRate,
          VITAL_RANGES.respiratoryRate,
        ),
      );
    }

    const firstError = checks.find(Boolean);

    if (firstError) {
      setVitalError(firstError);
      return;
    }

    setSavingVitals(true);

    try {
      const payload: Record<string, unknown> = {
        patientId: vitalForm.patientId.trim(),
        systolicBP: Number(vitalForm.systolicBP),
        diastolicBP: Number(vitalForm.diastolicBP),
        heartRate: Number(vitalForm.heartRate),
        spo2: Number(vitalForm.spo2),
        temperature: Number(vitalForm.temperature),
      };

      if (vitalForm.respiratoryRate.trim() !== '') {
        payload.respiratoryRate = Number(vitalForm.respiratoryRate);
      }

      if (vitalForm.notes.trim()) {
        payload.notes = vitalForm.notes.trim();
      }

      await apiRequest('/wards/vitals', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      const recordedPatient = patients.find(
        (patient) => patient._id === vitalForm.patientId,
      );

      setVitalModal(false);
      setVitalBedContext(null);
      await load();

      setVitalSuccess(
        `Recorded vitals${
          recordedPatient
            ? ` for ${recordedPatient.fullName} (${recordedPatient.mrn})`
            : ''
        } (BP ${payload.systolicBP}/${payload.diastolicBP}, SpO2 ${payload.spo2}%).`,
      );
    } catch (err) {
      setVitalError(
        (err as Error).message || 'Failed to record patient vitals.',
      );
    } finally {
      setSavingVitals(false);
    }
  }

  const totalBeds = beds.length;
  const occupied = beds.filter(
    (bed) => String(bed.status).toUpperCase() === 'OCCUPIED',
  ).length;
  const available = beds.filter(
    (bed) => String(bed.status).toUpperCase() === 'AVAILABLE',
  ).length;
  const occupancyPct =
    totalBeds > 0 ? Math.round((occupied / totalBeds) * 100) : 0;

  const wardBreakdown = Array.from(
    beds.reduce((acc, bed) => {
      const key = String(bed.wardType || 'GENERAL').toUpperCase();
      const entry = acc.get(key) ?? { total: 0, occupied: 0, available: 0 };

      entry.total += 1;

      const status = String(bed.status).toUpperCase();
      if (status === 'OCCUPIED') entry.occupied += 1;
      if (status === 'AVAILABLE') entry.available += 1;

      acc.set(key, entry);
      return acc;
    }, new Map<string, { total: number; occupied: number; available: number }>()),
  ).map(([wardType, stats]) => ({
    wardType,
    ...stats,
    pct: stats.total > 0 ? Math.round((stats.occupied / stats.total) * 100) : 0,
  }));

  const filteredBeds =
    wardFilter === 'ALL'
      ? beds
      : beds.filter(
          (bed) => String(bed.wardType).toUpperCase() === wardFilter,
        );

  return (
    <AppShell
      title="Nurse Station, Ward & Bed Management Dashboard"
      subtitle="Visual inpatient bed matrix, atomic admit/discharge transactions & vital signs monitoring"
      dbStatus={overview?.dbStatus}
    >
      {vitalSuccess && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{vitalSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setVitalSuccess('')}
            className="font-semibold underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {banner && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'success' && (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            )}
            <span>{banner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="font-semibold underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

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

      {loading ? (
        <div
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
          aria-label="Loading nurse KPIs"
        >
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-24 rounded-xl bg-white border border-slate-200 p-4 animate-pulse"
            >
              <div className="h-3 w-24 bg-slate-200 rounded mb-3" />
              <div className="h-6 w-16 bg-slate-200 rounded" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard
            title="Occupied / Total Beds"
            value={`${occupied} / ${totalBeds}`}
            subtitle={`${totalBeds} total ward beds`}
            icon={BedDouble}
            tone="rose"
          />

          <div className="bg-emerald-50/60 rounded-xl border border-emerald-200 p-4 shadow-xs hover:shadow-sm transition-shadow">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-emerald-700">
                  Available Beds
                </p>
                <p className="mt-1.5 text-2xl font-bold text-emerald-900">
                  {available}
                </p>
                <p className="mt-1 text-xs text-emerald-700">
                  Ready for admission
                </p>
              </div>
              <div className="p-2.5 rounded-lg shrink-0 bg-emerald-600 text-white">
                <Activity className="w-5 h-5" />
              </div>
            </div>
          </div>

          <KpiCard
            title="Ward Occupancy"
            value={`${occupancyPct}%`}
            subtitle={`${occupied} of ${totalBeds} beds occupied`}
            icon={Gauge}
            tone={
              occupancyPct >= 85
                ? 'rose'
                : occupancyPct >= 60
                  ? 'amber'
                  : 'teal'
            }
          />

          <KpiCard
            title="Vitals Recorded"
            value={vitals.length}
            subtitle={`${occupied} active IPD beds monitored`}
            icon={HeartPulse}
            tone="indigo"
          />
        </div>
      )}

      {/* Ward Occupancy Summary */}
      <div className="bg-white rounded-xl border border-slate-200 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
              Ward Occupancy Summary
            </h3>
            <p className="text-[11px] text-slate-500">
              Live capacity breakdown across hospital wards
            </p>
          </div>
          <span className="text-xs font-semibold text-slate-700">
            Overall:{' '}
            <span className="font-mono text-teal-700">{occupancyPct}%</span>
          </span>
        </div>

        <div
          role="progressbar"
          aria-label="Overall bed occupancy"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={loading ? undefined : occupancyPct}
          aria-valuetext={
            loading
              ? 'Loading bed occupancy'
              : `${occupied} of ${totalBeds} beds occupied (${occupancyPct}%)`
          }
          aria-busy={loading}
          className="w-full h-2 rounded-full bg-slate-100 overflow-hidden mb-3"
        >
          <div
            aria-hidden="true"
            className={`h-full transition-all duration-300 ${
              occupancyPct >= 85
                ? 'bg-rose-500'
                : occupancyPct >= 60
                  ? 'bg-amber-500'
                  : 'bg-emerald-500'
            }`}
            style={{ width: `${occupancyPct}%` }}
          />
        </div>

        {loading ? (
          <div className="h-8 rounded-lg bg-slate-100 animate-pulse" />
        ) : wardBreakdown.length === 0 ? (
          <p className="text-xs text-slate-500">No ward bed data available.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {wardBreakdown.map((ward) => (
              <div
                key={ward.wardType}
                className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-semibold text-slate-800">
                    {ward.wardType}
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-slate-600">
                    {ward.pct}%
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {ward.occupied}/{ward.total} occupied •{' '}
                  <span className="text-emerald-700 font-medium">
                    {ward.available} free
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Ward Bed Grid */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Hospital Ward & Bed Matrix
            </h3>
            <p className="text-xs text-slate-500">
              Click an available bed to admit an inpatient or discharge an
              occupied bed
            </p>
          </div>
          <button
            type="button"
            onClick={() => openVitalsModal()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
          >
            <Plus className="w-4 h-4" /> Record Patient Vitals
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 mb-4">
          {WARD_FILTER_TABS.map((tab) => {
            const count =
              tab.value === 'ALL'
                ? beds.length
                : beds.filter(
                    (bed) => String(bed.wardType).toUpperCase() === tab.value,
                  ).length;
            const active = wardFilter === tab.value;

            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => setWardFilter(tab.value)}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                  active
                    ? 'bg-[#0F2942] text-white border-[#0F2942]'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span>{tab.label}</span>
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

        {filteredBeds.length === 0 ? (
          <div className="py-10 px-4 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
            <BedDouble className="w-7 h-7 text-slate-400 mx-auto mb-2" />
            <p className="text-xs font-semibold text-slate-700">
              No beds found in the selected ward
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Switch ward filters to view available or occupied beds across
              other units.
            </p>
            {wardFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setWardFilter('ALL')}
                className="mt-3 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                Show All Wards
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {filteredBeds.map((bed) => {
              const normalizedStatus = String(bed.status).toUpperCase();
              const normalizedWard = String(bed.wardType).toUpperCase();
              const style =
                BED_CARD_STYLES[normalizedStatus] ?? BED_CARD_STYLES.MAINTENANCE;
              const wardBadgeStyle =
                WARD_TYPE_BADGES[normalizedWard] ??
                'bg-slate-100 text-slate-700 border-slate-200';

              return (
                <div
                  key={bed._id}
                  className={`rounded-xl border p-4 flex flex-col justify-between transition-all ${style.card}`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-bold text-slate-900">
                        {bed.bedCode}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium border ${style.statusBadge}`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${style.dot}`}
                        />
                        {normalizedStatus}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 mt-2">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase border ${wardBadgeStyle}`}
                      >
                        {bed.wardType}
                      </span>
                      {bed.wardName && (
                        <span className="text-xs font-medium text-slate-700">
                          {bed.wardName}
                        </span>
                      )}
                    </div>

                    <div className="text-[11px] text-slate-500 mt-1">
                      {bed.floor || 'Ward Floor'}
                      {typeof bed.dailyRateMinor === 'number'
                        ? ` • ${formatINR(bed.dailyRateMinor)}/day`
                        : ''}
                    </div>

                    {bed.currentPatientId && (
                      <div className="mt-3 p-2.5 rounded-lg bg-white border border-rose-100 text-xs">
                        <div className="font-semibold text-slate-900">
                          {bed.currentPatientId.fullName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          <span className="font-mono">
                            {bed.currentPatientId.mrn}
                          </span>
                          {bed.currentPatientId.bloodGroup
                            ? ` • ${bed.currentPatientId.bloodGroup}`
                            : ''}
                        </div>
                        {bed.admittedAt && (
                          <div className="text-[10px] text-slate-500 mt-0.5">
                            Admitted: {formatDateTime(bed.admittedAt)}
                          </div>
                        )}
                        {bed.assignedNurseName && (
                          <div className="text-[10px] text-teal-700 mt-0.5">
                            Nurse: {bed.assignedNurseName}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="mt-3 pt-2">
                    {normalizedStatus === 'AVAILABLE' && (
                      <button
                        type="button"
                        onClick={() => openAdmitModal(bed)}
                        className="w-full py-1.5 rounded-lg bg-[#0F2942] hover:bg-slate-800 text-white text-xs font-semibold"
                      >
                        Admit Patient
                      </button>
                    )}

                    {normalizedStatus === 'OCCUPIED' && (
                      <div className="space-y-1.5">
                        {bed.currentPatientId && (
                          <button
                            type="button"
                            onClick={() =>
                              openVitalsModal(
                                bed.currentPatientId?._id,
                                bed.bedCode,
                              )
                            }
                            className="w-full py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
                          >
                            <HeartPulse className="w-3.5 h-3.5" /> Record
                            Vitals
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={dischargingBedId === bed._id}
                          onClick={() => {
                            setDischargeError('');
                            setDischargeBed(bed);
                          }}
                          className="w-full py-1.5 rounded-lg border border-rose-300 text-rose-700 hover:bg-rose-100 disabled:opacity-60 disabled:cursor-not-allowed text-xs font-semibold inline-flex items-center justify-center gap-1"
                        >
                          {dischargingBedId === bed._id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <LogOut className="w-3.5 h-3.5" />
                          )}
                          {dischargingBedId === bed._id
                            ? 'Discharging...'
                            : 'Discharge Bed'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Recent Vitals Feed */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Latest Nursing Vitals Monitoring
            </h3>
            <p className="text-[11px] text-slate-500">
              Out-of-range alerts highlighted for SpO2 &lt; 94%, Temp &gt; 38 °C,
              BP (&lt;90 / &gt;140), HR (&lt;55 / &gt;110)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Filter by patient name or MRN..."
                value={vitalsSearch}
                onChange={(e) => setVitalsSearch(e.target.value)}
                className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 text-xs w-56"
              />
            </div>
            <button
              type="button"
              onClick={handleRefreshVitals}
              disabled={refreshingVitals}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-60 text-xs font-medium text-slate-700"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  refreshingVitals ? 'animate-spin' : ''
                }`}
              />
              {refreshingVitals ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>
        </div>

        {vitalsError && (
          <div className="mb-3 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center justify-between">
            <span>{vitalsError}</span>
            <button
              type="button"
              onClick={() => setVitalsError('')}
              className="font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {(() => {
          const normalizedQuery = vitalsSearch.trim().toLowerCase();
          const filteredVitals = normalizedQuery
            ? vitals.filter((v) => {
                const pt = typeof v.patientId === 'object' ? v.patientId : null;
                const nameMatch =
                  pt?.fullName?.toLowerCase().includes(normalizedQuery) ?? false;
                const mrnMatch =
                  pt?.mrn?.toLowerCase().includes(normalizedQuery) ?? false;
                return nameMatch || mrnMatch;
              })
            : vitals;

          if (loadingVitals && vitals.length === 0) {
            return (
              <div
                className="space-y-2 py-2"
                aria-label="Loading nursing vitals"
              >
                {[0, 1, 2, 3].map((row) => (
                  <div
                    key={row}
                    className="h-10 rounded-lg bg-slate-100 animate-pulse border border-slate-200/60"
                  />
                ))}
              </div>
            );
          }

          if (filteredVitals.length === 0) {
            return (
              <div className="py-10 px-4 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
                <HeartPulse className="w-7 h-7 text-slate-400 mx-auto mb-2" />
                <p className="text-xs font-semibold text-slate-700">
                  {normalizedQuery
                    ? 'No vital records match your patient filter'
                    : 'No nursing vitals recorded yet'}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {normalizedQuery
                    ? 'Try clearing or adjusting the patient search filter.'
                    : 'Use Record Patient Vitals above to log the first set of readings.'}
                </p>
                {normalizedQuery && (
                  <button
                    type="button"
                    onClick={() => setVitalsSearch('')}
                    className="mt-3 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Clear Filter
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
                    <th className="py-2 pr-3">Patient</th>
                    <th className="py-2 pr-3">BP (mmHg)</th>
                    <th className="py-2 pr-3">HR (bpm)</th>
                    <th className="py-2 pr-3">SpO2</th>
                    <th className="py-2 pr-3">Temp</th>
                    <th className="py-2 pr-3">Recorded By</th>
                    <th className="py-2">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredVitals.map((v) => {
                    const ext = v as VitalRecordResponse;
                    const pt =
                      typeof v.patientId === 'object' ? v.patientId : null;
                    const sys = ext.systolicBP ?? v.bpSystolic;
                    const dia = ext.diastolicBP ?? v.bpDiastolic;
                    const temp = ext.temperature ?? v.temperatureC;
                    const recordedBy =
                      (typeof ext.recordedBy === 'object'
                        ? ext.recordedBy?.fullName
                        : undefined) ??
                      v.recordedByName ??
                      'Nurse';
                    const timestamp = ext.recordedAt ?? v.createdAt;

                    const bpWarn =
                      typeof sys === 'number' && (sys > 140 || sys < 90);
                    const hrWarn = v.heartRate > 110 || v.heartRate < 55;
                    const spo2Critical = v.spo2 < 90;
                    const spo2Warn = v.spo2 < 94;
                    const tempWarn =
                      typeof temp === 'number' && (temp > 38 || temp < 35.5);

                    return (
                      <tr
                        key={v._id}
                        className="hover:bg-slate-50/70"
                      >
                        <td className="py-2.5 pr-3">
                          <div className="font-semibold text-slate-900">
                            {pt?.fullName ?? 'Patient'}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500">
                            {pt?.mrn ?? '—'}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 font-mono whitespace-nowrap">
                          <span
                            className={
                              bpWarn
                                ? 'font-semibold text-amber-700'
                                : 'text-slate-800'
                            }
                          >
                            {sys}/{dia}
                          </span>
                          {bpWarn && (
                            <span className="ml-1.5 inline-flex items-center px-1.5 py-0.2 rounded bg-amber-50 border border-amber-200 text-[10px] text-amber-800 font-sans">
                              {sys > 140 ? 'High' : 'Low'}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 font-mono whitespace-nowrap">
                          <span
                            className={
                              hrWarn
                                ? 'font-semibold text-amber-700'
                                : 'text-slate-800'
                            }
                          >
                            {v.heartRate}
                          </span>
                          {hrWarn && (
                            <span className="ml-1.5 inline-flex items-center px-1.5 py-0.2 rounded bg-amber-50 border border-amber-200 text-[10px] text-amber-800 font-sans">
                              {v.heartRate > 110 ? 'High' : 'Low'}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 font-mono whitespace-nowrap">
                          <span
                            className={`font-semibold ${
                              spo2Critical
                                ? 'text-rose-700'
                                : spo2Warn
                                  ? 'text-amber-700'
                                  : 'text-teal-700'
                            }`}
                          >
                            {v.spo2}%
                          </span>
                          {spo2Warn && (
                            <span
                              className={`ml-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded border text-[10px] font-sans ${
                                spo2Critical
                                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                                  : 'bg-amber-50 border-amber-200 text-amber-800'
                              }`}
                            >
                              <AlertTriangle className="w-2.5 h-2.5" />
                              Low
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 font-mono whitespace-nowrap">
                          <span
                            className={
                              tempWarn
                                ? 'font-semibold text-rose-700'
                                : 'text-slate-800'
                            }
                          >
                            {temp} °C
                          </span>
                          {tempWarn && (
                            <span className="ml-1.5 inline-flex items-center px-1.5 py-0.2 rounded bg-rose-50 border border-rose-200 text-[10px] text-rose-800 font-sans">
                              {temp > 38 ? 'Fever' : 'Low'}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 text-slate-600">
                          {recordedBy}
                        </td>
                        <td className="py-2.5 text-slate-400 whitespace-nowrap">
                          {formatDateTime(timestamp)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          );
        })()}
      </div>

      {/* Admit Modal */}
      <Modal
        open={!!admitBed}
        title={
          admitBed
            ? `Admit Patient to ${admitBed.bedCode} (${admitBed.wardType})`
            : 'Admit Patient'
        }
        onClose={closeAdmitModal}
      >
        <form onSubmit={handleAdmit} className="space-y-4">
          {admitBed && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <div>
                <span className="font-mono font-bold text-slate-900">
                  {admitBed.bedCode}
                </span>
                {admitBed.wardName && (
                  <span className="text-slate-600 ml-2">
                    • {admitBed.wardName}
                  </span>
                )}
                {admitBed.floor && (
                  <span className="text-slate-500 ml-2">
                    • {admitBed.floor}
                  </span>
                )}
              </div>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                {admitBed.wardType}
              </span>
            </div>
          )}

          {admitError && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
              {admitError}
            </div>
          )}

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700">
              Search &amp; Select Patient *
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by patient name, MRN, or phone..."
                value={admitPatientSearch}
                onChange={(e) => setAdmitPatientSearch(e.target.value)}
                disabled={admitting}
                className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <select
              value={resolvedAdmitPatientId}
              onChange={(e) => setSelectedPatientId(e.target.value)}
              disabled={filteredAdmitPatients.length === 0 || admitting}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white disabled:bg-slate-100"
            >
              {filteredAdmitPatients.length === 0 ? (
                <option value="">No matching patients found</option>
              ) : (
                filteredAdmitPatients.map((patient) => (
                  <option key={patient._id} value={patient._id}>
                    {patient.fullName} ({patient.mrn}) — {patient.careStatus}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Assigned Nurse Name{' '}
              <span className="text-slate-400 font-normal">(optional)</span>
            </label>
            <input
              type="text"
              placeholder="Defaults to current logged-in nurse if left blank"
              value={assignedNurseName}
              onChange={(e) => setAssignedNurseName(e.target.value)}
              disabled={admitting}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={admitting || !resolvedAdmitPatientId}
            className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            {admitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {admitting
              ? 'Admitting Patient...'
              : 'Confirm Admission (Atomic Transaction)'}
          </button>
        </form>
      </Modal>

      {/* Discharge Confirmation Modal */}
      <Modal
        open={!!dischargeBed}
        title={
          dischargeBed
            ? `Confirm Discharge — ${dischargeBed.bedCode}`
            : 'Confirm Discharge'
        }
        onClose={() => {
          if (dischargingBedId) return;
          setDischargeError('');
          setDischargeBed(null);
        }}
      >
        {dischargeBed && (
          <div className="space-y-4">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Bed</span>
                <span className="font-mono font-bold text-slate-900">
                  {dischargeBed.bedCode} ({dischargeBed.wardType})
                </span>
              </div>

              {dischargeBed.currentPatientId ? (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Patient</span>
                    <span className="font-semibold text-slate-900">
                      {dischargeBed.currentPatientId.fullName}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">MRN</span>
                    <span className="font-mono text-slate-700">
                      {dischargeBed.currentPatientId.mrn}
                    </span>
                  </div>
                </>
              ) : (
                <div className="text-slate-600">
                  No linked patient record; bed will be freed.
                </div>
              )}
            </div>

            {dischargeError && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {dischargeError}
              </div>
            )}

            <p className="text-xs text-slate-600">
              This will discharge the patient, mark their care status as
              discharged, and set{' '}
              <span className="font-mono font-semibold">
                {dischargeBed.bedCode}
              </span>{' '}
              back to{' '}
              <span className="font-semibold text-emerald-700">AVAILABLE</span>.
            </p>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={dischargingBedId === dischargeBed._id}
                onClick={() => {
                  setDischargeError('');
                  setDischargeBed(null);
                }}
                className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-60 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={dischargingBedId === dischargeBed._id}
                onClick={() => handleDischarge(dischargeBed)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-semibold"
              >
                {dischargingBedId === dischargeBed._id ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <LogOut className="w-3.5 h-3.5" />
                )}
                {dischargingBedId === dischargeBed._id
                  ? 'Discharging...'
                  : 'Confirm Discharge'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Record Vitals Modal */}
      <Modal
        open={vitalModal}
        title={
          vitalBedContext
            ? `Record Nursing Vitals — Bed ${vitalBedContext}`
            : 'Record Nursing Vitals'
        }
        onClose={closeVitalsModal}
      >
        <form onSubmit={handleRecordVitals} noValidate className="space-y-3">
          {vitalError && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
              {vitalError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Patient *
            </label>
            <select
              value={vitalForm.patientId}
              onChange={(e) =>
                setVitalForm({ ...vitalForm, patientId: e.target.value })
              }
              disabled={savingVitals || patients.length === 0}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white disabled:bg-slate-100"
            >
              {patients.length === 0 ? (
                <option value="">No patients available</option>
              ) : (
                patients.map((patient) => (
                  <option key={patient._id} value={patient._id}>
                    {patient.fullName} ({patient.mrn})
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                Systolic BP *
              </label>
              <input
                type="number"
                min={VITAL_RANGES.systolicBP.min}
                max={VITAL_RANGES.systolicBP.max}
                value={vitalForm.systolicBP}
                onChange={(e) =>
                  setVitalForm({
                    ...vitalForm,
                    systolicBP: e.target.value,
                  })
                }
                disabled={savingVitals}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm mt-0.5"
              />
              <span className="text-[10px] text-slate-400">50–260 mmHg</span>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                Diastolic BP *
              </label>
              <input
                type="number"
                min={VITAL_RANGES.diastolicBP.min}
                max={VITAL_RANGES.diastolicBP.max}
                value={vitalForm.diastolicBP}
                onChange={(e) =>
                  setVitalForm({
                    ...vitalForm,
                    diastolicBP: e.target.value,
                  })
                }
                disabled={savingVitals}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm mt-0.5"
              />
              <span className="text-[10px] text-slate-400">30–160 mmHg</span>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                Heart Rate *
              </label>
              <input
                type="number"
                min={VITAL_RANGES.heartRate.min}
                max={VITAL_RANGES.heartRate.max}
                value={vitalForm.heartRate}
                onChange={(e) =>
                  setVitalForm({
                    ...vitalForm,
                    heartRate: e.target.value,
                  })
                }
                disabled={savingVitals}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm mt-0.5"
              />
              <span className="text-[10px] text-slate-400">25–240 bpm</span>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                SpO2 *
              </label>
              <input
                type="number"
                min={VITAL_RANGES.spo2.min}
                max={VITAL_RANGES.spo2.max}
                value={vitalForm.spo2}
                onChange={(e) =>
                  setVitalForm({ ...vitalForm, spo2: e.target.value })
                }
                disabled={savingVitals}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm mt-0.5"
              />
              <span className="text-[10px] text-slate-400">50–100 %</span>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                Temperature *
              </label>
              <input
                type="number"
                step="0.1"
                min={VITAL_RANGES.temperature.min}
                max={VITAL_RANGES.temperature.max}
                value={vitalForm.temperature}
                onChange={(e) =>
                  setVitalForm({
                    ...vitalForm,
                    temperature: e.target.value,
                  })
                }
                disabled={savingVitals}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm mt-0.5"
              />
              <span className="text-[10px] text-slate-400">30–45 °C</span>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-700">
                Resp Rate
              </label>
              <input
                type="number"
                min={VITAL_RANGES.respiratoryRate.min}
                max={VITAL_RANGES.respiratoryRate.max}
                value={vitalForm.respiratoryRate}
                onChange={(e) =>
                  setVitalForm({
                    ...vitalForm,
                    respiratoryRate: e.target.value,
                  })
                }
                disabled={savingVitals}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm mt-0.5"
              />
              <span className="text-[10px] text-slate-400">
                5–60 /min (opt)
              </span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Observation Notes{' '}
              <span className="text-slate-400 font-normal">(optional)</span>
            </label>
            <input
              placeholder="Nursing shift observation notes"
              value={vitalForm.notes}
              onChange={(e) =>
                setVitalForm({ ...vitalForm, notes: e.target.value })
              }
              disabled={savingVitals}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={savingVitals || !vitalForm.patientId}
            className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            {savingVitals && <Loader2 className="w-4 h-4 animate-spin" />}
            {savingVitals ? 'Saving Vitals...' : 'Save Vitals'}
          </button>
        </form>
      </Modal>
    </AppShell>
  );
}