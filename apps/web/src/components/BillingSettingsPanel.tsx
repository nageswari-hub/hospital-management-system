import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Lock, Save, Settings, Shield } from 'lucide-react';
import { apiRequest, formatDateTime } from '../lib/api';

interface BillingSettingsData {
  hospitalName: string;
  hospitalAddress: string;
  contactEmail: string;
  contactPhone: string;
  taxEnabled: boolean;
  defaultTaxPct: number;
  invoicePrefix: string;
  nextSequenceNumber: number;
  defaultDueDays: number;
  currency: 'INR' | 'USD' | 'EUR';
  enabledPaymentMethods: string[];
  gatewayConfigured?: boolean;
}

interface AuditLogEntry {
  _id: string;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  summary: string;
  createdAt: string;
}

const ALL_METHODS = [
  { id: 'CASH', label: 'Cash' },
  { id: 'UPI', label: 'UPI' },
  { id: 'DEBIT_CARD', label: 'Debit Card' },
  { id: 'CREDIT_CARD', label: 'Credit Card' },
  { id: 'ONLINE_GATEWAY', label: 'Online Payment Gateway' },
];

export function BillingSettingsPanel() {
  const [settings, setSettings] = useState<BillingSettingsData | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  async function load() {
    setLoading(true);
    try {
      const [s, logs] = await Promise.all([
        apiRequest<BillingSettingsData>('/billing/settings'),
        apiRequest<AuditLogEntry[]>('/billing/audit-logs'),
      ]);
      setSettings(s);
      setAuditLogs(logs);
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Failed to load settings' });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setFeedback(null);
    try {
      await apiRequest('/billing/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      });
      setFeedback({ type: 'success', message: 'Billing settings saved. Historical invoices remain unchanged.' });
      await load();
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Failed to save settings' });
    } finally {
      setSaving(false);
    }
  }

  function toggleMethod(id: string) {
    if (!settings) return;
    const exists = settings.enabledPaymentMethods.includes(id);
    const next = exists
      ? settings.enabledPaymentMethods.filter((m) => m !== id)
      : [...settings.enabledPaymentMethods, id];
    if (next.length === 0) return;
    setSettings({ ...settings, enabledPaymentMethods: next });
  }

  if (loading) {
    return <p className="text-xs text-slate-400 py-8 text-center">Loading billing settings...</p>;
  }

  return (
    <div className="space-y-5">
      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            <span>{feedback.message}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="underline">Dismiss</button>
        </div>
      )}

      {settings && (
        <form onSubmit={handleSave} className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-5">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2">
              <Settings className="w-4 h-4 text-purple-600" />
              <h3 className="text-sm font-semibold text-slate-900">Billing Configuration</h3>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Hospital Name</label>
              <input required value={settings.hospitalName} onChange={(e) => setSettings({ ...settings, hospitalName: e.target.value })} className="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Hospital Address</label>
              <input required value={settings.hospitalAddress} onChange={(e) => setSettings({ ...settings, hospitalAddress: e.target.value })} className="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Contact Email</label>
              <input type="email" required value={settings.contactEmail} onChange={(e) => setSettings({ ...settings, contactEmail: e.target.value })} className="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Contact Phone</label>
              <input required value={settings.contactPhone} onChange={(e) => setSettings({ ...settings, contactPhone: e.target.value })} className="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs pt-2 border-t border-slate-100">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Invoice Prefix</label>
              <input required value={settings.invoicePrefix} onChange={(e) => setSettings({ ...settings, invoicePrefix: e.target.value.toUpperCase() })} className="w-full px-3 py-1.5 rounded-lg border border-slate-300 font-mono" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Next Sequence #</label>
              <input type="number" min={1} required value={settings.nextSequenceNumber} onChange={(e) => setSettings({ ...settings, nextSequenceNumber: Number(e.target.value) })} className="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Default Due Days</label>
              <input type="number" min={1} max={90} required value={settings.defaultDueDays} onChange={(e) => setSettings({ ...settings, defaultDueDays: Number(e.target.value) })} className="w-full px-3 py-1.5 rounded-lg border border-slate-300" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Default Tax (%)</label>
              <div className="flex items-center gap-2">
                <input type="checkbox" checked={settings.taxEnabled} onChange={(e) => setSettings({ ...settings, taxEnabled: e.target.checked })} aria-label="Enable Tax" />
                <input type="number" min={0} max={30} disabled={!settings.taxEnabled} value={settings.defaultTaxPct} onChange={(e) => setSettings({ ...settings, defaultTaxPct: Number(e.target.value) })} className="w-full px-3 py-1.5 rounded-lg border border-slate-300 disabled:opacity-50" />
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 text-xs">
            <div className="flex items-center justify-between mb-2">
              <span className="font-semibold text-slate-800">Enabled Payment Methods</span>
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                <Lock className="w-3 h-3" /> Gateway Credentials: {settings.gatewayConfigured ? 'Configured via ENV' : 'Not Configured'}
              </span>
            </div>
            <div className="flex flex-wrap gap-3">
              {ALL_METHODS.map((m) => (
                <label key={m.id} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50">
                  <input
                    type="checkbox"
                    checked={settings.enabledPaymentMethods.includes(m.id)}
                    onChange={() => toggleMethod(m.id)}
                  />
                  {m.label}
                </label>
              ))}
            </div>
          </div>
        </form>
      )}

      {/* RBAC Permissions Matrix */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
        <div className="flex items-center gap-2 mb-3">
          <Shield className="w-4 h-4 text-purple-600" />
          <h3 className="text-sm font-semibold text-slate-900">Billing Staff Access & RBAC Permissions</h3>
        </div>
        <div className="overflow-x-auto text-xs">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 uppercase">
                <th className="py-2 pr-3">Role</th>
                <th className="py-2 pr-3">Invoices</th>
                <th className="py-2 pr-3">Payments & Refunds</th>
                <th className="py-2 pr-3">Insurance Claims</th>
                <th className="py-2">Settings & Reports</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr><td className="py-2 pr-3 font-semibold">ADMIN</td><td className="py-2 pr-3">Create, Edit, Cancel, View</td><td className="py-2 pr-3">Record, Verify, Refund</td><td className="py-2 pr-3">Full Access</td><td className="py-2">Full Access</td></tr>
              <tr><td className="py-2 pr-3 font-semibold">BILLING</td><td className="py-2 pr-3">Create, Edit, Cancel, View</td><td className="py-2 pr-3">Record, Verify, Refund</td><td className="py-2 pr-3">Full Access</td><td className="py-2">View Reports & Settings</td></tr>
              <tr><td className="py-2 pr-3 font-semibold">RECEPTIONIST</td><td className="py-2 pr-3">Create, Edit, View</td><td className="py-2 pr-3">Record, Verify</td><td className="py-2 pr-3">Submit & View</td><td className="py-2">No Access</td></tr>
              <tr><td className="py-2 pr-3 font-semibold">PATIENT</td><td className="py-2 pr-3">View Own</td><td className="py-2 pr-3">Pay Own</td><td className="py-2 pr-3">No Access</td><td className="py-2">No Access</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Audit Logs */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">Billing Audit Logs</h3>
        <div className="overflow-x-auto text-xs">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 uppercase">
                <th className="py-2 pr-3">Action</th>
                <th className="py-2 pr-3">User</th>
                <th className="py-2 pr-3">Entity</th>
                <th className="py-2 pr-3">Summary</th>
                <th className="py-2">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.length === 0 ? (
                <tr><td colSpan={5} className="py-6 text-center text-slate-400">No audit logs recorded</td></tr>
              ) : (
                auditLogs.map((log) => (
                  <tr key={log._id}>
                    <td className="py-2 pr-3 font-mono font-semibold text-purple-700">{log.action}</td>
                    <td className="py-2 pr-3">{log.actorName} ({log.actorRole})</td>
                    <td className="py-2 pr-3">{log.entityType}</td>
                    <td className="py-2 pr-3 text-slate-600">{log.summary}</td>
                    <td className="py-2 text-slate-400">{formatDateTime(log.createdAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
