import { useEffect, useState, type FormEvent } from 'react';
import { Activity, BedDouble, HeartPulse, LogOut, Plus } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { KpiCard } from '../components/KpiCard';
import { Modal } from '../components/Modal';
import { apiRequest, formatDateTime, formatINR } from '../lib/api';
import type { DashboardOverview, PatientRecord, VitalRecordItem, WardBedRecord } from '../lib/types';

const WARD_FILTER_TABS = [
  { value: 'ALL', label: 'All' },
  { value: 'ICU', label: 'ICU' },
  { value: 'GENERAL', label: 'General' },
  { value: 'PRIVATE', label: 'Private' },
  { value: 'MATERNITY', label: 'Maternity' },
] as const;

const BED_CARD_STYLES: Record<string, { card: string; dot: string; statusBadge: string }> = {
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

export function NurseDashboard() {
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [beds, setBeds] = useState<WardBedRecord[]>([]);
  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [vitals, setVitals] = useState<VitalRecordItem[]>([]);
  const [wardFilter, setWardFilter] = useState<string>('ALL');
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

  const occupied = beds.filter((b) => String(b.status).toUpperCase() === 'OCCUPIED').length;
  const available = beds.filter((b) => String(b.status).toUpperCase() === 'AVAILABLE').length;
  const filteredBeds =
    wardFilter === 'ALL'
      ? beds
      : beds.filter((b) => String(b.wardType).toUpperCase() === wardFilter);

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
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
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

        <div className="flex flex-wrap items-center gap-1.5 mb-4">
          {WARD_FILTER_TABS.map((tab) => {
            const count =
              tab.value === 'ALL'
                ? beds.length
                : beds.filter((b) => String(b.wardType).toUpperCase() === tab.value).length;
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
                    active ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-700'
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
              Switch ward filters to view available or occupied beds across other units.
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
              const style = BED_CARD_STYLES[normalizedStatus] ?? BED_CARD_STYLES.MAINTENANCE;
              const wardBadgeStyle = WARD_TYPE_BADGES[normalizedWard] ?? 'bg-slate-100 text-slate-700 border-slate-200';

              return (
                <div
                  key={bed._id}
                  className={`rounded-xl border p-4 flex flex-col justify-between transition-all ${style.card}`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-bold text-slate-900">{bed.bedCode}</span>
                      <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium border ${style.statusBadge}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
                        {normalizedStatus}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 mt-2">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase border ${wardBadgeStyle}`}>
                        {bed.wardType}
                      </span>
                      {bed.wardName && (
                        <span className="text-xs font-medium text-slate-700">{bed.wardName}</span>
                      )}
                    </div>

                    <div className="text-[11px] text-slate-500 mt-1">
                      {bed.floor || 'Ward Floor'}
                      {typeof bed.dailyRateMinor === 'number' ? ` • ${formatINR(bed.dailyRateMinor)}/day` : ''}
                    </div>

                    {bed.currentPatientId && (
                      <div className="mt-3 p-2.5 rounded-lg bg-white border border-rose-100 text-xs">
                        <div className="font-semibold text-slate-900">{bed.currentPatientId.fullName}</div>
                        <div className="text-[11px] text-slate-500">
                          <span className="font-mono">{bed.currentPatientId.mrn}</span>
                          {bed.currentPatientId.bloodGroup ? ` • ${bed.currentPatientId.bloodGroup}` : ''}
                        </div>
                        {bed.admittedAt && (
                          <div className="text-[10px] text-slate-500 mt-0.5">
                            Admitted: {formatDateTime(bed.admittedAt)}
                          </div>
                        )}
                        {bed.assignedNurseName && (
                          <div className="text-[10px] text-teal-700 mt-0.5">Nurse: {bed.assignedNurseName}</div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="mt-3 pt-2">
                    {normalizedStatus === 'AVAILABLE' && (
                      <button
                        type="button"
                        onClick={() => setAdmitBed(bed)}
                        className="w-full py-1.5 rounded-lg bg-[#0F2942] hover:bg-slate-800 text-white text-xs font-semibold"
                      >
                        Admit Patient
                      </button>
                    )}
                    {normalizedStatus === 'OCCUPIED' && (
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
              );
            })}
          </div>
        )}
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
                return (
                  <tr key={v._id}>
                    <td className="py-2.5 pr-3 font-semibold text-slate-900">
                      {pt?.fullName ?? 'Patient'} <span className="text-slate-400 font-normal">{pt?.mrn}</span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono">{v.bpSystolic}/{v.bpDiastolic}</td>
                    <td className="py-2.5 pr-3 font-mono">{v.heartRate}</td>
                    <td className="py-2.5 pr-3 font-mono font-semibold text-teal-700">{v.spo2}%</td>
                    <td className="py-2.5 pr-3 font-mono">{v.temperatureC} °C</td>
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
