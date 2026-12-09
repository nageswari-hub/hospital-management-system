import { useEffect, useState, type FormEvent } from 'react';
import { Activity, BedDouble, CheckCircle2, HeartPulse, Loader2, LogOut, Plus } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { KpiCard } from '../components/KpiCard';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { apiRequest, formatDateTime, formatINR } from '../lib/api';
import type { DashboardOverview, PatientRecord, VitalRecordItem, WardBedRecord } from '../lib/types';

const VITAL_RANGES = {
  systolicBP: { min: 50, max: 260, label: 'Systolic BP (50–260 mmHg)' },
  diastolicBP: { min: 30, max: 160, label: 'Diastolic BP (30–160 mmHg)' },
  heartRate: { min: 25, max: 240, label: 'Heart Rate (25–240 bpm)' },
  spo2: { min: 50, max: 100, label: 'SpO2 (50–100%)' },
  temperature: { min: 30, max: 45, label: 'Temperature (30–45 °C)' },
  respiratoryRate: { min: 5, max: 60, label: 'Respiratory Rate (5–60 /min)' },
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

function validateVitalRange(raw: string, spec: { min: number; max: number; label: string }): string | null {
  if (raw.trim() === '') return `${spec.label} is required.`;
  const num = Number(raw);
  if (!Number.isFinite(num) || num < spec.min || num > spec.max) {
    return `${spec.label} must be between ${spec.min} and ${spec.max}.`;
  }
  return null;
}

export function NurseDashboard() {
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [beds, setBeds] = useState<WardBedRecord[]>([]);
  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [vitals, setVitals] = useState<VitalRecordItem[]>([]);
  const [admitBed, setAdmitBed] = useState<WardBedRecord | null>(null);
  const [selectedPatientId, setSelectedPatientId] = useState('');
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
    const [ov, b, pts, v] = await Promise.all([
      apiRequest<DashboardOverview>('/dashboard/overview'),
      apiRequest<WardBedRecord[]>('/wards/beds'),
      apiRequest<PatientRecord[]>('/patients'),
      apiRequest<VitalRecordItem[]>('/wards/vitals'),
    ]);
    setOverview(ov);
    setBeds(b);
    setPatients(pts);
    setVitals(v);
    if (pts.length > 0) {
      setSelectedPatientId((prev) => prev || pts[0]._id);
      setVitalForm((prev) => ({ ...prev, patientId: prev.patientId || pts[0]._id }));
    }
  }

  useEffect(() => {
    load().catch(console.error);
  }, []);

  async function handleAdmit(e: FormEvent) {
    e.preventDefault();
    if (!admitBed) return;
    await apiRequest(`/wards/beds/${admitBed._id}/admit`, {
      method: 'POST',
      body: JSON.stringify({ patientId: selectedPatientId }),
    });
    setAdmitBed(null);
    await load();
  }

  async function handleDischarge(bedId: string) {
    await apiRequest(`/wards/beds/${bedId}/discharge`, { method: 'POST' });
    await load();
  }

  function openVitalsModal(patientId?: string, bedCode?: string) {
    setVitalError('');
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

    const checks = [
      validateVitalRange(vitalForm.systolicBP, VITAL_RANGES.systolicBP),
      validateVitalRange(vitalForm.diastolicBP, VITAL_RANGES.diastolicBP),
      validateVitalRange(vitalForm.heartRate, VITAL_RANGES.heartRate),
      validateVitalRange(vitalForm.spo2, VITAL_RANGES.spo2),
      validateVitalRange(vitalForm.temperature, VITAL_RANGES.temperature),
    ];
    if (vitalForm.respiratoryRate.trim() !== '') {
      checks.push(validateVitalRange(vitalForm.respiratoryRate, VITAL_RANGES.respiratoryRate));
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

      const recordedPatient = patients.find((p) => p._id === vitalForm.patientId);
      setVitalModal(false);
      setVitalBedContext(null);
      await load();
      setVitalSuccess(
        `Recorded vitals${recordedPatient ? ` for ${recordedPatient.fullName} (${recordedPatient.mrn})` : ''} (BP ${payload.systolicBP}/${payload.diastolicBP}, SpO2 ${payload.spo2}%).`
      );
    } catch (err) {
      setVitalError((err as Error).message || 'Failed to record patient vitals.');
    } finally {
      setSavingVitals(false);
    }
  }

  const occupied = beds.filter((b) => b.status === 'OCCUPIED').length;
  const available = beds.filter((b) => b.status === 'AVAILABLE').length;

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
          <button type="button" onClick={() => setVitalSuccess('')} className="font-semibold underline shrink-0">
            Dismiss
          </button>
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard title="Occupied Beds" value={`${occupied} / ${beds.length}`} icon={BedDouble} tone="rose" />
        <KpiCard title="Available Beds" value={available} icon={Activity} tone="teal" />
        <KpiCard title="Vitals Recorded" value={vitals.length} icon={HeartPulse} tone="indigo" />
      </div>

      {/* Ward Bed Grid */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Hospital Ward & Bed Matrix</h3>
            <p className="text-xs text-slate-500">Click an available bed to admit an inpatient or discharge an occupied bed</p>
          </div>
          <button
            type="button"
            onClick={() => openVitalsModal()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
          >
            <Plus className="w-4 h-4" /> Record Patient Vitals
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {beds.map((bed) => (
            <div
              key={bed._id}
              className={`rounded-xl border p-4 flex flex-col justify-between transition-all ${
                bed.status === 'OCCUPIED'
                  ? 'bg-rose-50/50 border-rose-200'
                  : bed.status === 'AVAILABLE'
                  ? 'bg-emerald-50/40 border-emerald-200'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-bold text-slate-900">{bed.bedCode}</span>
                  <StatusBadge value={bed.status} />
                </div>
                <div className="text-xs font-medium text-slate-700 mt-1">
                  {bed.wardName} ({bed.wardType})
                </div>
                <div className="text-[11px] text-slate-500">
                  {bed.floor} • {formatINR(bed.dailyRateMinor)}/day
                </div>

                {bed.currentPatientId && (
                  <div className="mt-3 p-2.5 rounded-lg bg-white border border-rose-100 text-xs">
                    <div className="font-semibold text-slate-900">{bed.currentPatientId.fullName}</div>
                    <div className="text-[11px] text-slate-500">
                      {bed.currentPatientId.mrn} • {bed.currentPatientId.bloodGroup}
                    </div>
                    {bed.assignedNurseName && (
                      <div className="text-[10px] text-teal-700 mt-0.5">Nurse: {bed.assignedNurseName}</div>
                    )}
                  </div>
                )}
              </div>

              <div className="mt-3 pt-2">
                {bed.status === 'AVAILABLE' && (
                  <button
                    type="button"
                    onClick={() => setAdmitBed(bed)}
                    className="w-full py-1.5 rounded-lg bg-[#0F2942] hover:bg-slate-800 text-white text-xs font-semibold"
                  >
                    Admit Patient
                  </button>
                )}
                {bed.status === 'OCCUPIED' && (
                  <div className="space-y-1.5">
                    {bed.currentPatientId && (
                      <button
                        type="button"
                        onClick={() => openVitalsModal(bed.currentPatientId?._id, bed.bedCode)}
                        className="w-full py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
                      >
                        <HeartPulse className="w-3.5 h-3.5" /> Record Vitals
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDischarge(bed._id)}
                      className="w-full py-1.5 rounded-lg border border-rose-300 text-rose-700 hover:bg-rose-100 text-xs font-semibold inline-flex items-center justify-center gap-1"
                    >
                      <LogOut className="w-3.5 h-3.5" /> Discharge Bed
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Recent Vitals Feed */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">Latest Nursing Vitals Monitoring</h3>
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
                <th className="py-2">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {vitals.map((v) => {
                const pt = typeof v.patientId === 'object' ? v.patientId : null;
                const extended = v as VitalRecordItem & {
                  systolicBP?: number;
                  diastolicBP?: number;
                  temperature?: number;
                };
                const sys = extended.systolicBP ?? v.bpSystolic;
                const dia = extended.diastolicBP ?? v.bpDiastolic;
                const temp = extended.temperature ?? v.temperatureC;
                return (
                  <tr key={v._id}>
                    <td className="py-2.5 pr-3 font-semibold text-slate-900">
                      {pt?.fullName ?? 'Patient'} <span className="text-slate-400 font-normal">{pt?.mrn}</span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono">{sys}/{dia}</td>
                    <td className="py-2.5 pr-3 font-mono">{v.heartRate}</td>
                    <td className="py-2.5 pr-3 font-mono font-semibold text-teal-700">{v.spo2}%</td>
                    <td className="py-2.5 pr-3 font-mono">{temp} °C</td>
                    <td className="py-2.5 pr-3 text-slate-600">{v.recordedByName}</td>
                    <td className="py-2.5 text-slate-400">{formatDateTime(v.createdAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Admit Modal */}
      <Modal open={!!admitBed} title={`Admit Patient to ${admitBed?.bedCode ?? ''}`} onClose={() => setAdmitBed(null)}>
        <form onSubmit={handleAdmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Select Patient</label>
            <select
              value={selectedPatientId}
              onChange={(e) => setSelectedPatientId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            >
              {patients.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.fullName} ({p.mrn}) — {p.careStatus}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className="w-full py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold">
            Confirm Admission (Atomic Transaction)
          </button>
        </form>
      </Modal>

      {/* Record Vitals Modal */}
      <Modal
        open={vitalModal}
        title={vitalBedContext ? `Record Nursing Vitals — Bed ${vitalBedContext}` : 'Record Nursing Vitals'}
        onClose={closeVitalsModal}
      >
        <form onSubmit={handleRecordVitals} noValidate className="space-y-3">
          {vitalError && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
              {vitalError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Patient *</label>
            <select
              value={vitalForm.patientId}
              onChange={(e) => setVitalForm({ ...vitalForm, patientId: e.target.value })}
              disabled={savingVitals || patients.length === 0}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white disabled:bg-slate-100"
            >
              {patients.length === 0 ? (
                <option value="">No patients available</option>
              ) : (
                patients.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.fullName} ({p.mrn})
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-slate-700">Systolic BP *</label>
              <input
                type="number"
                min={VITAL_RANGES.systolicBP.min}
                max={VITAL_RANGES.systolicBP.max}
                value={vitalForm.systolicBP}
                onChange={(e) => setVitalForm({ ...vitalForm, systolicBP: e.target.value })}
                disabled={savingVitals}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm mt-0.5"
              />
              <span className="text-[10px] text-slate-400">50–260 mmHg</span>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700">Diastolic BP *</label>
              <input
                type="number"
                min={VITAL_RANGES.diastolicBP.min}
                max={VITAL_RANGES.diastolicBP.max}
                value={vitalForm.diastolicBP}
                onChange={(e) => setVitalForm({ ...vitalForm, diastolicBP: e.target.value })}
                disabled={savingVitals}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm mt-0.5"
              />
              <span className="text-[10px] text-slate-400">30–160 mmHg</span>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700">Heart Rate *</label>
              <input
                type="number"
                min={VITAL_RANGES.heartRate.min}
                max={VITAL_RANGES.heartRate.max}
                value={vitalForm.heartRate}
                onChange={(e) => setVitalForm({ ...vitalForm, heartRate: e.target.value })}
                disabled={savingVitals}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm mt-0.5"
              />
              <span className="text-[10px] text-slate-400">25–240 bpm</span>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700">SpO2 *</label>
              <input
                type="number"
                min={VITAL_RANGES.spo2.min}
                max={VITAL_RANGES.spo2.max}
                value={vitalForm.spo2}
                onChange={(e) => setVitalForm({ ...vitalForm, spo2: e.target.value })}
                disabled={savingVitals}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm mt-0.5"
              />
              <span className="text-[10px] text-slate-400">50–100 %</span>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700">Temperature *</label>
              <input
                type="number"
                step="0.1"
                min={VITAL_RANGES.temperature.min}
                max={VITAL_RANGES.temperature.max}
                value={vitalForm.temperature}
                onChange={(e) => setVitalForm({ ...vitalForm, temperature: e.target.value })}
                disabled={savingVitals}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm mt-0.5"
              />
              <span className="text-[10px] text-slate-400">30–45 °C</span>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700">Resp Rate</label>
              <input
                type="number"
                min={VITAL_RANGES.respiratoryRate.min}
                max={VITAL_RANGES.respiratoryRate.max}
                value={vitalForm.respiratoryRate}
                onChange={(e) => setVitalForm({ ...vitalForm, respiratoryRate: e.target.value })}
                disabled={savingVitals}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm mt-0.5"
              />
              <span className="text-[10px] text-slate-400">5–60 /min (opt)</span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Observation Notes <span className="text-slate-400 font-normal">(optional)</span>
            </label>
            <input
              placeholder="Nursing shift observation notes"
              value={vitalForm.notes}
              onChange={(e) => setVitalForm({ ...vitalForm, notes: e.target.value })}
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
