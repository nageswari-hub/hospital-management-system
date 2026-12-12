import { useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  BedDouble,
  Building2,
  CreditCard,
  FlaskConical,
  Pill,
  Plus,
  RefreshCw,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { KpiCard } from '../components/KpiCard';
import { BarChartCard, DonutChartCard } from '../components/Charts';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { apiRequest, formatDateTime, formatINR } from '../lib/api';
import type { DashboardOverview } from '../lib/types';

interface StaffUser {
  _id: string;
  email: string;
  fullName: string;
  role: string;
  status: string;
  departmentId?: { name: string };
}

interface DepartmentItem {
  _id: string;
  code: string;
  name: string;
  floor: string;
  active: boolean;
}

interface SupportRequestItem {
  _id: string;
  category: string;
  subject: string;
  message: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
  createdAt: string;
  patientId?: { fullName?: string; mrn?: string };
}

export function AdminDashboard() {
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [supportRequests, setSupportRequests] = useState<SupportRequestItem[]>([]);
  const [updatingSupportId, setUpdatingSupportId] = useState<string | null>(null);
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [auditQuery, setAuditQuery] = useState<string>('');
  const [deptModal, setDeptModal] = useState(false);
  const [deptForm, setDeptForm] = useState({ code: '', name: '', floor: '', headDoctorName: '' });
  const [error, setError] = useState('');

  async function load() {
    const [ov, usr, depts, requests] = await Promise.all([
      apiRequest<DashboardOverview>('/dashboard/overview'),
      apiRequest<StaffUser[]>('/admin/users'),
      apiRequest<DepartmentItem[]>('/admin/departments'),
      apiRequest<SupportRequestItem[]>('/admin/support-requests'),
    ]);
    setOverview(ov);
    setUsers(usr);
    setDepartments(depts);
    setSupportRequests(requests);
  }

  useEffect(() => {
    load().catch((e) => setError((e as Error).message));
  }, []);

  async function handleToggleUser(id: string) {
    setError('');
    try {
      await apiRequest(`/admin/users/${id}/toggle`, { method: 'PATCH' });
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function handleToggleDept(id: string) {
    setError('');
    try {
      await apiRequest(`/admin/departments/${id}/toggle`, { method: 'PATCH' });
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function handleCreateDept(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/admin/departments', {
        method: 'POST',
        body: JSON.stringify(deptForm),
      });
      setDeptForm({ code: '', name: '', floor: '', headDoctorName: '' });
      setDeptModal(false);
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function updateSupportStatus(id: string, status: SupportRequestItem['status']) {
    setError('');
    setUpdatingSupportId(id);
    try {
      await apiRequest(`/admin/support-requests/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setUpdatingSupportId(null);
    }
  }

  const k = overview?.kpis;
  const filteredUsers = roleFilter === 'ALL' ? users : users.filter((u) => u.role === roleFilter);
  const filteredAudit = (overview?.recentAudit ?? []).filter((log) => {
    const q = auditQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      log.action.toLowerCase().includes(q) ||
      log.summary.toLowerCase().includes(q) ||
      log.actorName.toLowerCase().includes(q)
    );
  });

  return (
    <AppShell
      title="Hospital Director & Admin Dashboard"
      subtitle="Enterprise clinical KPIs, MongoDB Atlas health, ward capacity, staff RBAC & immutable audit trail"
      dbStatus={overview?.dbStatus}
    >
      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="font-semibold underline">Dismiss</button>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="Registered Patients"
          value={k?.totalPatients ?? '—'}
          subtitle={`${k?.ipdPatients ?? 0} currently admitted (IPD)`}
          icon={Users}
          tone="navy"
        />
        <KpiCard
          title="Bed Occupancy"
          value={k ? `${k.occupancyPct}%` : '—'}
          subtitle={`${k?.occupiedBeds ?? 0} occupied / ${k?.totalBeds ?? 0} total beds`}
          icon={BedDouble}
          tone="teal"
        />
        <KpiCard
          title="Collected Revenue"
          value={k ? formatINR(k.totalRevenueMinor) : '—'}
          subtitle={`Outstanding: ${k ? formatINR(k.totalOutstandingMinor) : '—'}`}
          icon={CreditCard}
          tone="indigo"
        />
        <KpiCard
          title="Clinical Alerts"
          value={(k?.criticalLabResults ?? 0) + (k?.lowStockMedicines ?? 0)}
          subtitle={`${k?.criticalLabResults ?? 0} critical labs • ${k?.lowStockMedicines ?? 0} low stock meds`}
          icon={ShieldAlert}
          tone="rose"
        />
      </div>

      {/* Operational Mini KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3">
          <Building2 className="w-5 h-5 text-teal-600" />
          <div>
            <div className="text-xs text-slate-500">Departments / Doctors</div>
            <div className="text-base font-bold text-slate-900">
              {k?.departmentsCount ?? 0} Depts • {k?.totalDoctors ?? 0} MDs
            </div>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3">
          <Activity className="w-5 h-5 text-indigo-600" />
          <div>
            <div className="text-xs text-slate-500">Active Appointments</div>
            <div className="text-base font-bold text-slate-900">
              {k?.activeAppointments ?? 0} of {k?.totalAppointments ?? 0}
            </div>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3">
          <FlaskConical className="w-5 h-5 text-amber-600" />
          <div>
            <div className="text-xs text-slate-500">Pending Lab Orders</div>
            <div className="text-base font-bold text-slate-900">{k?.pendingLabOrders ?? 0}</div>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-3">
          <Pill className="w-5 h-5 text-emerald-600" />
          <div>
            <div className="text-xs text-slate-500">Pending Prescriptions</div>
            <div className="text-base font-bold text-slate-900">{k?.pendingPrescriptions ?? 0}</div>
          </div>
        </div>
      </div>

      {/* Analytics Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <BarChartCard
          title="Revenue by Department (INR)"
          subtitle="Billed totals across clinical units"
          valuePrefix="₹"
          barColor="#0F2942"
          items={(overview?.charts.revenueByDepartment ?? []).map((r) => ({
            label: r.department,
            value: r.amount,
          }))}
        />
        <BarChartCard
          title="Ward Bed Utilization (%)"
          subtitle="Live occupancy rate per ward type"
          barColor="#0D9488"
          items={(overview?.charts.wardOccupancy ?? []).map((w) => ({
            label: `${w.wardType} (${w.occupied}/${w.total})`,
            value: w.occupancyPct,
          }))}
        />
        <DonutChartCard
          title="Diagnostics Mix"
          subtitle="Lab & radiology orders by specialty"
          segments={(overview?.charts.labByCategory ?? []).map((c, idx) => ({
            label: c.category,
            value: c.count,
            color: ['#0D9488', '#0F2942', '#6366F1', '#F59E0B', '#E11D48'][idx % 5],
          }))}
        />
      </div>

      {/* Visit & Appointment Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <BarChartCard
          title="OPD & Emergency Visits by Department"
          subtitle="Total appointments across clinical specialties"
          barColor="#4F46E5"
          items={(overview?.charts.departmentVisits ?? []).map((d) => ({
            label: d.department,
            value: d.count,
          }))}
        />
        <DonutChartCard
          title="Appointment Status Breakdown"
          subtitle="Live distribution across scheduled, checked-in and completed"
          segments={(overview?.charts.appointmentStatuses ?? []).map((s, idx) => ({
            label: s.status.replace(/_/g, ' '),
            value: s.count,
            color: ['#0D9488', '#6366F1', '#0F2942', '#F59E0B', '#E11D48'][idx % 5],
          }))}
        />
      </div>

      {/* Clinical Departments Strip */}
      <div className="bg-white rounded-xl border border-slate-200 p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-slate-900">Clinical Departments ({departments.length})</h3>
          <span className="text-[11px] text-slate-500">Click badge to toggle active status</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {departments.map((d) => (
            <button
              key={d._id}
              type="button"
              onClick={() => handleToggleDept(d._id)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                d.active
                  ? 'bg-teal-50 border-teal-200 text-teal-800 hover:bg-teal-100'
                  : 'bg-slate-100 border-slate-200 text-slate-500 hover:bg-slate-200'
              }`}
            >
              <span className="font-mono font-bold mr-1">{d.code}</span> {d.name} • {d.active ? 'Active' : 'Inactive'}
            </button>
          ))}
        </div>
      </div>

      {/* Staff Directory & Audit Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Staff & Portal Accounts (RBAC)</h3>
              <p className="text-xs text-slate-500">Manage role access across all 8 hospital modules</p>
            </div>
            <div className="flex items-center gap-2">
              <select
                aria-label="Filter accounts by role"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700"
              >
                <option value="ALL">All Roles ({users.length})</option>
                {['ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST', 'LAB_TECH', 'PHARMACIST', 'BILLING', 'PATIENT'].map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setDeptModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" /> Add Department
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase">
                  <th className="py-2.5 pr-3">Name</th>
                  <th className="py-2.5 pr-3">Role</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-400">
                      {roleFilter === 'ALL'
                        ? 'No accounts found.'
                        : `No ${roleFilter.toLowerCase()} accounts found.`}
                    </td>
                  </tr>
                ) : filteredUsers.map((u) => (
                  <tr key={u._id}>
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold text-slate-900">{u.fullName}</div>
                      <div className="text-[11px] text-slate-500">{u.email}</div>
                    </td>
                    <td className="py-2.5 pr-3 font-medium text-slate-700">{u.role}</td>
                    <td className="py-2.5 pr-3">
                      <StatusBadge value={u.status} />
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleToggleUser(u._id)}
                        className="px-2.5 py-1 rounded-md border border-slate-200 hover:bg-slate-50 text-[11px] font-medium text-slate-700"
                      >
                        {u.status === 'ACTIVE' ? 'Disable' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="mb-3 text-sm font-semibold text-slate-900">Patient Support Requests</h3>
          {supportRequests.length === 0 ? <p className="text-xs text-slate-500">No support requests.</p> : (
            <div className="space-y-2">{supportRequests.map((request) => (
              <article key={request._id} className="flex flex-col gap-3 rounded-lg border border-slate-100 p-3 sm:flex-row sm:items-start sm:justify-between">
                <div><div className="text-xs font-semibold text-slate-900">{request.subject} <span className="font-normal text-slate-500">— {request.patientId?.fullName} ({request.patientId?.mrn})</span></div><p className="mt-1 text-xs text-slate-600">{request.message}</p><p className="mt-1 text-[10px] text-slate-400">{request.category.replace('_', ' ')} • {formatDateTime(request.createdAt)}</p></div>
                <select aria-label={`Update support request ${request.subject}`} disabled={updatingSupportId === request._id} value={request.status} onChange={(e) => void updateSupportStatus(request._id, e.target.value as SupportRequestItem['status'])} className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs">
                  <option value="OPEN">Open</option><option value="IN_PROGRESS">In progress</option><option value="RESOLVED">Resolved</option>
                </select>
              </article>
            ))}</div>
          )}
        </section>

        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-start justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Recent Security & Clinical Audit Log</h3>
              <p className="text-xs text-slate-500">Immutable event feed stored in MongoDB Atlas</p>
            </div>
            <button
              type="button"
              onClick={() => load().catch((e) => setError((e as Error).message))}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
          </div>
          <input
            type="search"
            placeholder="Search audit action, actor, or summary..."
            value={auditQuery}
            onChange={(e) => setAuditQuery(e.target.value)}
            className="w-full px-3 py-1.5 mb-3 rounded-lg border border-slate-200 text-xs"
          />

          <div className="space-y-3">
            {filteredAudit.map((log) => (
              <div key={log._id} className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">{log.action}</span>
                  <span className="text-[10px] text-slate-400">{formatDateTime(log.createdAt)}</span>
                </div>
                <p className="text-slate-600 mt-1">{log.summary}</p>
                <div className="text-[10px] text-teal-700 mt-1 font-medium">
                  {log.actorName} ({log.actorRole})
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <Modal open={deptModal} title="Add Clinical Department" onClose={() => setDeptModal(false)}>
        <form onSubmit={handleCreateDept} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Code</label>
              <input
                required
                placeholder="DERM"
                value={deptForm.code}
                onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Floor</label>
              <input
                required
                placeholder="2nd Floor"
                value={deptForm.floor}
                onChange={(e) => setDeptForm({ ...deptForm, floor: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Department Name</label>
            <input
              required
              placeholder="Dermatology"
              value={deptForm.name}
              onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Head Doctor Name</label>
            <input
              placeholder="Dr. Kavita Rao"
              value={deptForm.headDoctorName}
              onChange={(e) => setDeptForm({ ...deptForm, headDoctorName: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold"
          >
            Save Department
          </button>
        </form>
      </Modal>
    </AppShell>
  );
}
