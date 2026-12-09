import { useEffect, useState } from 'react';
import { Activity, AlertCircle, CheckCircle2, Clock, RefreshCw, Users } from 'lucide-react';
import { apiRequest, formatDate, formatDateTime } from '../lib/api';
import type { AppointmentRecord } from '../lib/types';
import { KpiCard } from './KpiCard';
import { StatusBadge } from './StatusBadge';

interface QueueData {
  liveQueue: {
    appointment: AppointmentRecord;
    currentlyServingToken: string | null;
    patientsAhead: number;
    estimatedWaitMinutes: number;
    totalInQueue: number;
    lastUpdated: string;
  } | null;
  history: AppointmentRecord[];
}

export function PatientQueuePanel() {
  const [data, setData] = useState<QueueData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [checkingIn, setCheckingIn] = useState(false);

  async function loadQueue() {
    setError(null);
    try {
      const res = await apiRequest<QueueData>('/appointments/my-queue');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load queue status');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadQueue();
    const timer = setInterval(loadQueue, 15000);
    return () => clearInterval(timer);
  }, []);

  async function handleCheckIn(id: string) {
    setCheckingIn(true);
    setError(null);
    try {
      await apiRequest(`/appointments/${id}/check-in`, { method: 'POST' });
      await loadQueue();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Check-in failed');
    } finally {
      setCheckingIn(false);
    }
  }

  const live = data?.liveQueue;

  return (
    <div className="space-y-5">
      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <p className="text-xs text-slate-400 py-8 text-center">Loading live queue...</p>
      ) : !live ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-400">
          You have no active appointments in the queue today.
        </div>
      ) : (
        <>
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-lg font-bold text-teal-700">{live.appointment.tokenNumber}</span>
                <StatusBadge value={live.appointment.status} />
              </div>
              <p className="text-xs text-slate-600 mt-1">
                Dr. {live.appointment.doctorId?.fullName} • {live.appointment.departmentId?.name ?? 'OPD'} • {live.appointment.slotLabel}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Last updated: {formatDateTime(live.lastUpdated)} (auto-refreshes every 15s)
              </p>
            </div>
            <div className="flex items-center gap-2">
              {live.appointment.status === 'SCHEDULED' && (
                <button
                  type="button"
                  disabled={checkingIn}
                  onClick={() => handleCheckIn(live.appointment._id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" /> {checkingIn ? 'Checking in...' : 'Check In Now'}
                </button>
              )}
              <button
                type="button"
                onClick={loadQueue}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Refresh
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <KpiCard title="Currently Serving" value={live.currentlyServingToken ?? 'Waiting'} icon={Activity} tone="teal" />
            <KpiCard title="Patients Ahead" value={live.patientsAhead} subtitle={`${live.totalInQueue} total in queue`} icon={Users} tone="navy" />
            <KpiCard title="Approx. Wait Time" value={`~${live.estimatedWaitMinutes} min`} subtitle="Approximate estimate" icon={Clock} tone="indigo" />
          </div>
        </>
      )}

      {/* Queue History */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">Queue History</h3>
        {(data?.history ?? []).length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">No queue history</p>
        ) : (
          <div className="overflow-x-auto text-xs">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase">
                  <th className="py-2 pr-3">Token</th>
                  <th className="py-2 pr-3">Doctor</th>
                  <th className="py-2 pr-3">Department</th>
                  <th className="py-2 pr-3">Date & Slot</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data?.history ?? []).map((h) => (
                  <tr key={h._id}>
                    <td className="py-2 pr-3 font-mono font-semibold text-teal-700">{h.tokenNumber}</td>
                    <td className="py-2 pr-3">Dr. {h.doctorId?.fullName}</td>
                    <td className="py-2 pr-3">{h.departmentId?.name ?? 'OPD'}</td>
                    <td className="py-2 pr-3 text-slate-500">{formatDate(h.scheduledAt)} • {h.slotLabel}</td>
                    <td className="py-2"><StatusBadge value={h.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
