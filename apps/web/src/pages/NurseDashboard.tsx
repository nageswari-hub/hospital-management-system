import { useEffect, useState, type FormEvent } from 'react';
import { Activity, BedDouble, HeartPulse, Loader2, LogOut, Plus, Search } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { KpiCard } from '../components/KpiCard';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { apiRequest, formatDateTime, formatINR } from '../lib/api';
import type { DashboardOverview, PatientRecord, VitalRecordItem, WardBedRecord } from '../lib/types';

export function NurseDashboard() {
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [beds, setBeds] = useState<WardBedRecord[]>([]);
  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [vitals, setVitals] = useState<VitalRecordItem[]>([]);
  const [admitBed, setAdmitBed] = useState<WardBedRecord | null>(null);
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [admitPatientSearch, setAdmitPatientSearch] = useState('');
  const [assignedNurseName, setAssignedNurseName] = useState('');
  const [admitting, setAdmitting] = useState(false);
  const [admitError, setAdmitError] = useState('');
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
        (p) =>
          p.fullName.toLowerCase().includes(normalizedAdmitSearch) ||
          p.mrn.toLowerCase().includes(normalizedAdmitSearch) ||
          p.phone.toLowerCase().includes(normalizedAdmitSearch)
      )
    : patients;

  const resolvedAdmitPatientId = filteredAdmitPatients.some((p) => p._id === selectedPatientId)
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
      setAdmitError((err as Error).message || 'Failed to admit patient to bed.');
    } finally {
      setAdmitting(false);
    }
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
                {String(bed.status).toUpperCase() === 'AVAILABLE' && (
                  <button
                    type="button"
                    onClick={() => openAdmitModal(bed)}
                    className="w-full py-1.5 rounded-lg bg-[#0F2942] hover:bg-slate-800 text-white text-xs font-semibold"
                  >
                    Admit Patient
                  </button>
                )}
                {String(bed.status).toUpperCase() === 'OCCUPIED' && (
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
      <Modal
        open={!!admitBed}
        title={admitBed ? `Admit Patient to ${admitBed.bedCode} (${admitBed.wardType})` : 'Admit Patient'}
        onClose={closeAdmitModal}
      >
        <form onSubmit={handleAdmit} className="space-y-4">
          {admitBed && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <div>
                <span className="font-mono font-bold text-slate-900">{admitBed.bedCode}</span>
                {admitBed.wardName && <span className="text-slate-600 ml-2">• {admitBed.wardName}</span>}
                {admitBed.floor && <span className="text-slate-500 ml-2">• {admitBed.floor}</span>}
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
            <label className="block text-xs font-medium text-slate-700">Search & Select Patient *</label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by patient name, MRN, or phone..."
                value={admitPatientSearch}
                onChange={(e) => setAdmitPatientSearch(e.target.value)}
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
                filteredAdmitPatients.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.fullName} ({p.mrn}) — {p.careStatus}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Assigned Nurse Name <span className="text-slate-400 font-normal">(optional)</span>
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
            {admitting ? 'Admitting Patient...' : 'Confirm Admission (Atomic Transaction)'}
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
