import { useEffect, useState, type FormEvent } from 'react';
import { ClipboardCheck, FlaskConical, Pill, Stethoscope, Users } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { KpiCard } from '../components/KpiCard';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { apiRequest, formatDateTime } from '../lib/api';
import type { AppointmentRecord, DashboardOverview, LabOrderRecord, MedicineRecord } from '../lib/types';

export function DoctorDashboard() {
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [appointments, setAppointments] = useState<AppointmentRecord[]>([]);
  const [medicines, setMedicines] = useState<MedicineRecord[]>([]);
  const [labs, setLabs] = useState<LabOrderRecord[]>([]);
  const [selectedAppt, setSelectedAppt] = useState<AppointmentRecord | null>(null);
  const [consultForm, setConsultForm] = useState({
    chiefComplaint: '',
    clinicalNotes: '',
    diagnosisCode: 'J06.9',
    diagnosisName: '',
    medId: '',
    dosage: '500mg',
    frequency: 'Twice daily',
    quantity: 10,
    labTestName: '',
    labCategory: 'HEMATOLOGY' as const,
  });

  async function load() {
    const [ov, appts, meds, labOrders] = await Promise.all([
      apiRequest<DashboardOverview>('/dashboard/overview'),
      apiRequest<AppointmentRecord[]>('/appointments'),
      apiRequest<MedicineRecord[]>('/pharmacy/medicines'),
      apiRequest<LabOrderRecord[]>('/lab/orders'),
    ]);
    setOverview(ov);
    setAppointments(appts);
    setMedicines(meds);
    setLabs(labOrders);
    if (meds.length > 0 && !consultForm.medId) {
      setConsultForm((prev) => ({ ...prev, medId: meds[0]._id }));
    }
  }

  useEffect(() => {
    load().catch(console.error);
  }, []);

  async function updateStatus(id: string, status: string) {
    await apiRequest(`/appointments/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await load();
  }

  async function submitConsultation(e: FormEvent) {
    e.preventDefault();
    if (!selectedAppt) return;

    await apiRequest('/clinical/consultations', {
      method: 'POST',
      body: JSON.stringify({
        appointmentId: selectedAppt._id,
        chiefComplaint: consultForm.chiefComplaint,
        clinicalNotes: consultForm.clinicalNotes,
        diagnosisCode: consultForm.diagnosisCode,
        diagnosisName: consultForm.diagnosisName,
        prescriptionItems: consultForm.medId
          ? [
              {
                medicineId: consultForm.medId,
                dosage: consultForm.dosage,
                frequency: consultForm.frequency,
                durationDays: 5,
                quantity: Number(consultForm.quantity),
              },
            ]
          : [],
        labTests: consultForm.labTestName
          ? [
              {
                testName: consultForm.labTestName,
                category: consultForm.labCategory,
                priority: 'ROUTINE',
                priceMinor: 75000,
              },
            ]
          : [],
      }),
    });
    setSelectedAppt(null);
    setConsultForm({
      ...consultForm,
      chiefComplaint: '',
      clinicalNotes: '',
      diagnosisName: '',
      labTestName: '',
    });
    await load();
  }

  const waiting = appointments.filter((a) => a.status === 'CHECKED_IN' || a.status === 'IN_CONSULTATION');
  const completed = appointments.filter((a) => a.status === 'COMPLETED');
  const activeAppointments = appointments.filter(
    (a) => a.status === 'SCHEDULED' || a.status === 'CHECKED_IN' || a.status === 'IN_CONSULTATION'
  );

  return (
    <AppShell
      title="Doctor & Clinical Consultation Dashboard"
      subtitle="Live OPD/Emergency queue, atomic consultation + e-prescription + lab order submission"
      dbStatus={overview?.dbStatus}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard title="Waiting / Active Queue" value={waiting.length} icon={Users} tone="teal" />
        <KpiCard title="Completed Consults" value={completed.length} icon={ClipboardCheck} tone="navy" />
        <KpiCard
          title="Critical Lab Alerts"
          value={labs.filter((l) => l.flag === 'CRITICAL').length}
          icon={FlaskConical}
          tone="rose"
        />
        <KpiCard title="Formulary Medicines" value={medicines.length} icon={Pill} tone="indigo" />
      </div>

      {/* Patient Queue */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <div className="mb-4">
          <h3 className="text-sm font-semibold text-slate-900">Active Patient Consultation Queue</h3>
          <p className="text-xs text-slate-500">Click "Consult & Prescribe" to record clinical notes, E-Rx & Lab Orders in one transaction</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 uppercase">
                <th className="py-2.5 pr-3">Token</th>
                <th className="py-2.5 pr-3">Patient</th>
                <th className="py-2.5 pr-3">Reason & Allergies</th>
                <th className="py-2.5 pr-3">Priority</th>
                <th className="py-2.5 pr-3">Status</th>
                <th className="py-2.5 text-right">Clinical Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activeAppointments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    No active appointments in the consultation queue
                  </td>
                </tr>
              ) : activeAppointments.map((a) => (
                <tr key={a._id}>
                  <td className="py-3 pr-3 font-mono font-semibold text-slate-900">{a.tokenNumber}</td>
                  <td className="py-3 pr-3">
                    <div className="font-semibold text-slate-900">{a.patientId?.fullName}</div>
                    <div className="text-[11px] text-slate-500">
                      {a.patientId?.mrn} • {a.patientId?.bloodGroup} • {a.slotLabel}
                    </div>
                  </td>
                  <td className="py-3 pr-3 max-w-xs">
                    <div className="text-slate-700">{a.reason}</div>
                    {a.patientId?.allergies?.length > 0 && (
                      <div className="text-[10px] text-rose-600 font-semibold mt-0.5">
                        Allergy: {a.patientId.allergies.join(', ')}
                      </div>
                    )}
                  </td>
                  <td className="py-3 pr-3">
                    <StatusBadge value={a.priority} />
                  </td>
                  <td className="py-3 pr-3">
                    <StatusBadge value={a.status} />
                  </td>
                  <td className="py-3 text-right space-x-2">
                    {a.status === 'SCHEDULED' && (
                      <button
                        type="button"
                        onClick={() => updateStatus(a._id, 'CHECKED_IN')}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-[11px] font-medium hover:bg-slate-50"
                      >
                        Check In
                      </button>
                    )}
                    {a.status !== 'COMPLETED' && a.status !== 'CANCELLED' && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedAppt(a);
                          setConsultForm((p) => ({ ...p, chiefComplaint: a.reason }));
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-semibold"
                      >
                        <Stethoscope className="w-3.5 h-3.5" /> Consult & Prescribe
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Lab Results */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">Recent Diagnostic Lab Results</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {labs.slice(0, 6).map((lab) => (
            <div key={lab._id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-slate-900">{lab.orderCode}</span>
                <StatusBadge value={lab.flag} />
              </div>
              <div className="font-semibold text-sm text-slate-900 mt-1">{lab.testName}</div>
              <div className="text-xs text-slate-500">
                {lab.patientId?.fullName} ({lab.patientId?.mrn})
              </div>
              <div className="mt-2 text-xs text-slate-700">
                {lab.resultValue ? (
                  <span>
                    Result: <strong>{lab.resultValue} {lab.unit}</strong> (Ref: {lab.referenceRange})
                  </span>
                ) : (
                  <span className="text-slate-400">Status: {lab.sampleStatus} • {formatDateTime(lab.createdAt)}</span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      <Modal
        open={!!selectedAppt}
        title={`Clinical Consultation — ${selectedAppt?.patientId?.fullName ?? ''} (${selectedAppt?.tokenNumber ?? ''})`}
        onClose={() => setSelectedAppt(null)}
      >
        <form onSubmit={submitConsultation} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Chief Complaint</label>
            <input
              required
              value={consultForm.chiefComplaint}
              onChange={(e) => setConsultForm({ ...consultForm, chiefComplaint: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">ICD-10 Code</label>
              <input
                required
                value={consultForm.diagnosisCode}
                onChange={(e) => setConsultForm({ ...consultForm, diagnosisCode: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Diagnosis Name</label>
              <input
                required
                placeholder="Acute Upper Respiratory Infection"
                value={consultForm.diagnosisName}
                onChange={(e) => setConsultForm({ ...consultForm, diagnosisName: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Clinical Notes</label>
            <textarea
              required
              rows={2}
              placeholder="Examination findings, advice and follow-up plan"
              value={consultForm.clinicalNotes}
              onChange={(e) => setConsultForm({ ...consultForm, clinicalNotes: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div className="p-3 rounded-xl bg-teal-50/70 border border-teal-200 space-y-2">
            <div className="text-xs font-semibold text-teal-900">E-Prescription (Sent to Pharmacy Queue)</div>
            <select
              value={consultForm.medId}
              onChange={(e) => setConsultForm({ ...consultForm, medId: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
            >
              {medicines.map((m) => (
                <option key={m._id} value={m._id}>
                  {m.name} (Stock: {m.stockQty})
                </option>
              ))}
            </select>
            <div className="grid grid-cols-3 gap-2">
              <input
                placeholder="Dosage"
                value={consultForm.dosage}
                onChange={(e) => setConsultForm({ ...consultForm, dosage: e.target.value })}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
              />
              <input
                placeholder="Frequency"
                value={consultForm.frequency}
                onChange={(e) => setConsultForm({ ...consultForm, frequency: e.target.value })}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
              />
              <input
                type="number"
                min={1}
                placeholder="Qty"
                value={consultForm.quantity}
                onChange={(e) => setConsultForm({ ...consultForm, quantity: Number(e.target.value) })}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
              />
            </div>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="text-xs font-semibold text-slate-800">Optional Lab Order</div>
            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="Test name (e.g., Lipid Profile)"
                value={consultForm.labTestName}
                onChange={(e) => setConsultForm({ ...consultForm, labTestName: e.target.value })}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
              />
              <select
                value={consultForm.labCategory}
                onChange={(e) => setConsultForm({ ...consultForm, labCategory: e.target.value as typeof consultForm.labCategory })}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
              >
                <option value="HEMATOLOGY">HEMATOLOGY</option>
                <option value="BIOCHEMISTRY">BIOCHEMISTRY</option>
                <option value="RADIOLOGY">RADIOLOGY</option>
                <option value="CARDIOLOGY">CARDIOLOGY</option>
              </select>
            </div>
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold"
          >
            Complete Consultation & Dispatch Orders
          </button>
        </form>
      </Modal>
    </AppShell>
  );
}
