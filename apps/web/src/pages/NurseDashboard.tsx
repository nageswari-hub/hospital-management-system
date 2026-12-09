import { useEffect, useState, type FormEvent } from 'react';
import { Activity, AlertTriangle, BedDouble, HeartPulse, LogOut, Plus, RefreshCw, Search } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { KpiCard } from '../components/KpiCard';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { apiRequest, formatDateTime, formatINR } from '../lib/api';
import type { DashboardOverview, PatientRecord, VitalRecordItem, WardBedRecord } from '../lib/types';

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
  const [loadingVitals, setLoadingVitals] = useState(true);
  const [refreshingVitals, setRefreshingVitals] = useState(false);
  const [vitalsSearch, setVitalsSearch] = useState('');
  const [vitalsError, setVitalsError] = useState('');
  const [admitBed, setAdmitBed] = useState<WardBedRecord | null>(null);
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [vitalModal, setVitalModal] = useState(false);
  const [vitalForm, setVitalForm] = useState({
    patientId: '',
    bpSystolic: 120,
    bpDiastolic: 80,
    heartRate: 76,
    spo2: 98,
    temperatureC: 36.8,
    respiratoryRate: 16,
    notes: '',
  });

  async function load() {
    try {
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
    } finally {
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
    load().catch((err) => setVitalsError((err as Error).message));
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

  async function handleRecordVitals(e: FormEvent) {
    e.preventDefault();
    await apiRequest('/wards/vitals', {
      method: 'POST',
      body: JSON.stringify({
        ...vitalForm,
        bpSystolic: Number(vitalForm.bpSystolic),
        bpDiastolic: Number(vitalForm.bpDiastolic),
        heartRate: Number(vitalForm.heartRate),
        spo2: Number(vitalForm.spo2),
        temperatureC: Number(vitalForm.temperatureC),
        respiratoryRate: Number(vitalForm.respiratoryRate),
      }),
    });
    setVitalModal(false);
    await load();
  }

  const occupied = beds.filter((b) => b.status === 'OCCUPIED').length;
  const available = beds.filter((b) => b.status === 'AVAILABLE').length;

  return (
    <AppShell
      title="Nurse Station, Ward & Bed Management Dashboard"
      subtitle="Visual inpatient bed matrix, atomic admit/discharge transactions & vital signs monitoring"
      dbStatus={overview?.dbStatus}
    >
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
            onClick={() => setVitalModal(true)}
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
                  <button
                    type="button"
                    onClick={() => handleDischarge(bed._id)}
                    className="w-full py-1.5 rounded-lg border border-rose-300 text-rose-700 hover:bg-rose-100 text-xs font-semibold inline-flex items-center justify-center gap-1"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Discharge Bed
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Recent Vitals Feed */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Latest Nursing Vitals Monitoring
            </h3>
            <p className="text-[11px] text-slate-500">
              Out-of-range alerts highlighted for SpO2 &lt; 94%, Temp &gt; 38 °C, BP (&lt;90 / &gt;140), HR (&lt;55 / &gt;110)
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
              <RefreshCw className={`w-3.5 h-3.5 ${refreshingVitals ? 'animate-spin' : ''}`} />
              {refreshingVitals ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>
        </div>

        {vitalsError && (
          <div className="mb-3 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center justify-between">
            <span>{vitalsError}</span>
            <button type="button" onClick={() => setVitalsError('')} className="font-semibold underline">
              Dismiss
            </button>
          </div>
        )}

        {(() => {
          const normalizedQuery = vitalsSearch.trim().toLowerCase();
          const filteredVitals = normalizedQuery
            ? vitals.filter((v) => {
                const pt = typeof v.patientId === 'object' ? v.patientId : null;
                const nameMatch = pt?.fullName?.toLowerCase().includes(normalizedQuery) ?? false;
                const mrnMatch = pt?.mrn?.toLowerCase().includes(normalizedQuery) ?? false;
                return nameMatch || mrnMatch;
              })
            : vitals;

          if (loadingVitals && vitals.length === 0) {
            return (
              <div className="space-y-2 py-2" aria-label="Loading nursing vitals">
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
                  {normalizedQuery ? 'No vital records match your patient filter' : 'No nursing vitals recorded yet'}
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
                    const pt = typeof v.patientId === 'object' ? v.patientId : null;
                    const sys = ext.systolicBP ?? v.bpSystolic;
                    const dia = ext.diastolicBP ?? v.bpDiastolic;
                    const temp = ext.temperature ?? v.temperatureC;
                    const recordedBy =
                      (typeof ext.recordedBy === 'object' ? ext.recordedBy?.fullName : undefined) ??
                      v.recordedByName ??
                      'Nurse';
                    const timestamp = ext.recordedAt ?? v.createdAt;

                    const bpWarn = typeof sys === 'number' && (sys > 140 || sys < 90);
                    const hrWarn = v.heartRate > 110 || v.heartRate < 55;
                    const spo2Critical = v.spo2 < 90;
                    const spo2Warn = v.spo2 < 94;
                    const tempWarn = typeof temp === 'number' && (temp > 38 || temp < 35.5);

                    return (
                      <tr key={v._id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 pr-3">
                          <div className="font-semibold text-slate-900">{pt?.fullName ?? 'Patient'}</div>
                          <div className="text-[11px] font-mono text-slate-500">{pt?.mrn ?? '—'}</div>
                        </td>
                        <td className="py-2.5 pr-3 font-mono whitespace-nowrap">
                          <span className={bpWarn ? 'font-semibold text-amber-700' : 'text-slate-800'}>
                            {sys}/{dia}
                          </span>
                          {bpWarn && (
                            <span className="ml-1.5 inline-flex items-center px-1.5 py-0.2 rounded bg-amber-50 border border-amber-200 text-[10px] text-amber-800 font-sans">
                              {sys > 140 ? 'High' : 'Low'}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 font-mono whitespace-nowrap">
                          <span className={hrWarn ? 'font-semibold text-amber-700' : 'text-slate-800'}>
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
                          <span className={tempWarn ? 'font-semibold text-rose-700' : 'text-slate-800'}>
                            {temp} °C
                          </span>
                          {tempWarn && (
                            <span className="ml-1.5 inline-flex items-center px-1.5 py-0.2 rounded bg-rose-50 border border-rose-200 text-[10px] text-rose-800 font-sans">
                              {temp > 38 ? 'Fever' : 'Low'}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 text-slate-600">{recordedBy}</td>
                        <td className="py-2.5 text-slate-400 whitespace-nowrap">{formatDateTime(timestamp)}</td>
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
      <Modal open={vitalModal} title="Record Nursing Vitals" onClose={() => setVitalModal(false)}>
        <form onSubmit={handleRecordVitals} className="space-y-3">
          <select
            value={vitalForm.patientId}
            onChange={(e) => setVitalForm({ ...vitalForm, patientId: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          >
            {patients.map((p) => (
              <option key={p._id} value={p._id}>{p.fullName} ({p.mrn})</option>
            ))}
          </select>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-[11px] text-slate-500">BP Sys</label>
              <input type="number" value={vitalForm.bpSystolic} onChange={(e) => setVitalForm({ ...vitalForm, bpSystolic: Number(e.target.value) })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="text-[11px] text-slate-500">BP Dia</label>
              <input type="number" value={vitalForm.bpDiastolic} onChange={(e) => setVitalForm({ ...vitalForm, bpDiastolic: Number(e.target.value) })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="text-[11px] text-slate-500">Heart Rate</label>
              <input type="number" value={vitalForm.heartRate} onChange={(e) => setVitalForm({ ...vitalForm, heartRate: Number(e.target.value) })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="text-[11px] text-slate-500">SpO2 (%)</label>
              <input type="number" value={vitalForm.spo2} onChange={(e) => setVitalForm({ ...vitalForm, spo2: Number(e.target.value) })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="text-[11px] text-slate-500">Temp (°C)</label>
              <input type="number" step="0.1" value={vitalForm.temperatureC} onChange={(e) => setVitalForm({ ...vitalForm, temperatureC: Number(e.target.value) })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="text-[11px] text-slate-500">Resp Rate</label>
              <input type="number" value={vitalForm.respiratoryRate} onChange={(e) => setVitalForm({ ...vitalForm, respiratoryRate: Number(e.target.value) })} className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm" />
            </div>
          </div>
          <input
            placeholder="Nursing shift observation notes"
            value={vitalForm.notes}
            onChange={(e) => setVitalForm({ ...vitalForm, notes: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
          <button type="submit" className="w-full py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold">
            Save Vitals
          </button>
        </form>
      </Modal>
    </AppShell>
  );
}
