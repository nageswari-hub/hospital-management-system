import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, PackagePlus, Pill, ShieldAlert } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { KpiCard } from '../components/KpiCard';
import { BarChartCard } from '../components/Charts';
import { StatusBadge } from '../components/StatusBadge';
import { apiRequest, formatDate, formatINR } from '../lib/api';
import type { DashboardOverview, MedicineRecord, PrescriptionRecord } from '../lib/types';

export function PharmacyDashboard() {
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [medicines, setMedicines] = useState<MedicineRecord[]>([]);
  const [prescriptions, setPrescriptions] = useState<PrescriptionRecord[]>([]);
  const [error, setError] = useState('');

  async function load() {
    const [ov, meds, rx] = await Promise.all([
      apiRequest<DashboardOverview>('/dashboard/overview'),
      apiRequest<MedicineRecord[]>('/pharmacy/medicines'),
      apiRequest<PrescriptionRecord[]>('/pharmacy/prescriptions'),
    ]);
    setOverview(ov);
    setMedicines(meds);
    setPrescriptions(rx);
  }

  useEffect(() => {
    load().catch((e) => setError((e as Error).message));
  }, []);

  async function handleDispense(rxId: string) {
    setError('');
    try {
      await apiRequest(`/pharmacy/prescriptions/${rxId}/dispense`, { method: 'POST' });
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function handleRestock(medId: string) {
    await apiRequest(`/pharmacy/medicines/${medId}/restock`, {
      method: 'PATCH',
      body: JSON.stringify({ addQty: 50 }),
    });
    await load();
  }

  const lowStock = medicines.filter((m) => m.stockQty <= m.reorderLevel).length;
  const pendingRx = prescriptions.filter((p) => p.status === 'PENDING').length;
  const today = new Date().toDateString();
  const dispensedToday = prescriptions.filter((prescription) => {
    if (prescription.status !== 'DISPENSED' || !prescription.dispensedAt) return false;
    return new Date(prescription.dispensedAt).toDateString() === today;
  }).length;

  return (
    <AppShell
      title="Pharmacy & Inventory Dashboard"
      subtitle="E-Prescription fulfillment queue, atomic stock deduction & batch/expiry monitoring"
      dbStatus={overview?.dbStatus}
    >
      {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard title="Pending E-Prescriptions" value={pendingRx} icon={Pill} tone="teal" />
        <KpiCard title="Total Stock SKUs" value={medicines.length} icon={PackagePlus} tone="navy" />
        <KpiCard title="Low Stock Alerts" value={lowStock} icon={ShieldAlert} tone="rose" />
        <KpiCard title="Dispensed Today" value={dispensedToday} icon={CheckCircle2} tone="indigo" />
      </div>

      {/* E-Prescription Queue */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">E-Prescription Fulfillment Queue</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {prescriptions.map((rx) => (
            <div key={rx._id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-slate-900">{rx.rxNumber}</span>
                  <StatusBadge value={rx.status} />
                </div>
                <div className="text-sm font-semibold text-slate-900 mt-1">
                  {rx.patientId?.fullName} <span className="text-xs font-normal text-slate-500">({rx.patientId?.mrn})</span>
                </div>
                <div className="text-xs text-slate-500">Prescribed by {rx.doctorId?.fullName}</div>
                <ul className="mt-3 space-y-1.5 text-xs">
                  {rx.items.map((item, idx) => (
                    <li key={idx} className="flex items-center justify-between bg-white px-2.5 py-1.5 rounded-lg border border-slate-200">
                      <span>
                        <strong>{item.medicineName}</strong> • {item.dosage} ({item.frequency})
                      </span>
                      <span className="font-mono font-semibold text-teal-700">x{item.quantity}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mt-3 pt-2">
                {rx.status === 'PENDING' ? (
                  <button
                    type="button"
                    onClick={() => handleDispense(rx._id)}
                    className="w-full py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
                  >
                    Dispense & Deduct Inventory (Atomic)
                  </button>
                ) : (
                  <div className="text-[11px] text-slate-500">
                    Dispensed by {rx.dispensedByName}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Inventory & Stock Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Medicine Stock & Expiry Ledger</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase">
                  <th className="py-2 pr-3">SKU & Medicine</th>
                  <th className="py-2 pr-3">Batch / Expiry</th>
                  <th className="py-2 pr-3">Stock Qty</th>
                  <th className="py-2 pr-3">Unit Price</th>
                  <th className="py-2 text-right">Restock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {medicines.map((m) => {
                  const isLow = m.stockQty <= m.reorderLevel;
                  return (
                    <tr key={m._id}>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-slate-900">{m.name}</div>
                        <div className="text-[11px] text-slate-500">{m.sku} • {m.manufacturer}</div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="font-mono">{m.batchNo}</div>
                        <div className="text-[11px] text-slate-500">{formatDate(m.expiryDate)}</div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className={`font-mono font-bold ${isLow ? 'text-rose-600' : 'text-slate-900'}`}>
                          {m.stockQty}
                        </span>
                        {isLow && (
                          <span className="ml-1.5 inline-flex items-center gap-0.5 text-[10px] text-rose-600 font-semibold">
                            <AlertCircle className="w-3 h-3" /> Low
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3">{formatINR(m.unitPriceMinor)}</td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleRestock(m._id)}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-[11px] font-medium"
                        >
                          +50 Units
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-4">
          <BarChartCard
            title="Current Stock Levels"
            subtitle="Units on hand by SKU"
            barColor="#0D9488"
            items={medicines.map((m) => ({ label: m.name, value: m.stockQty }))}
          />
        </div>
      </div>
    </AppShell>
  );
}
