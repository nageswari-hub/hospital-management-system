import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCheck,
  Mail,
  MailOpen,
  Search,
  Settings,
  Trash2,
} from 'lucide-react';
import { apiRequest, formatDateTime } from '../lib/api';
import { StatusBadge } from './StatusBadge';

interface NotificationItem {
  _id: string;
  type: string;
  category: 'INVOICE' | 'PAYMENT' | 'REFUND' | 'CLAIM' | 'REMINDER';
  title: string;
  message: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  read: boolean;
  invoiceNumber?: string;
  claimNumber?: string;
  createdAt: string;
}

interface NotificationsResponse {
  items: NotificationItem[];
  total: number;
  unreadCount: number;
  page: number;
  limit: number;
  totalPages: number;
}

interface NotificationPrefs {
  inApp: boolean;
  email: boolean;
  sms: boolean;
  categories: string[];
  dueReminderDays: number;
  providersConfigured?: { email: boolean; sms: boolean };
}

export function BillingNotificationsPanel() {
  const [data, setData] = useState<NotificationsResponse | null>(null);
  const [prefs, setPrefs] = useState<NotificationPrefs | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [readFilter, setReadFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [showPrefs, setShowPrefs] = useState(false);

  async function loadNotifications(p = page) {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(p),
        limit: '8',
        category,
        read: readFilter,
      });
      if (search.trim()) params.set('q', search.trim());
      const [res, prefRes] = await Promise.all([
        apiRequest<NotificationsResponse>(`/billing/notifications?${params.toString()}`),
        apiRequest<NotificationPrefs>('/billing/notifications/preferences'),
      ]);
      setData(res);
      setPrefs(prefRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load notifications');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadNotifications(page);
  }, [page, category, readFilter]);

  async function handleToggleRead(n: NotificationItem) {
    await apiRequest(`/billing/notifications/${n._id}/read`, {
      method: 'PATCH',
      body: JSON.stringify({ read: !n.read }),
    });
    await loadNotifications(page);
  }

  async function handleMarkAllRead() {
    await apiRequest('/billing/notifications/mark-all-read', { method: 'POST' });
    await loadNotifications(page);
  }

  async function handleArchive(id: string) {
    await apiRequest(`/billing/notifications/${id}`, { method: 'DELETE' });
    await loadNotifications(page);
  }

  async function handleSavePrefs(next: NotificationPrefs) {
    setPrefs(next);
    await apiRequest('/billing/notifications/preferences', {
      method: 'PUT',
      body: JSON.stringify(next),
    });
  }

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-purple-100 text-purple-700">
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-900">Billing Notification Center</h3>
                {data && (
                  <span className="px-2 py-0.5 rounded-full bg-purple-600 text-white text-[11px] font-semibold">
                    {data.unreadCount} unread
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">Invoices, payments, refunds, claims, and due-date alerts</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Search notifications"
                placeholder="Search alerts..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    setPage(1);
                    loadNotifications(1);
                  }
                }}
                className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <select
              aria-label="Filter by category"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="ALL">All Categories</option>
              <option value="INVOICE">Invoice</option>
              <option value="PAYMENT">Payment</option>
              <option value="REFUND">Refund</option>
              <option value="CLAIM">Insurance Claim</option>
              <option value="REMINDER">Reminder</option>
            </select>
            <select
              aria-label="Filter by read status"
              value={readFilter}
              onChange={(e) => {
                setReadFilter(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="ALL">All</option>
              <option value="UNREAD">Unread</option>
              <option value="READ">Read</option>
            </select>
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold"
            >
              <CheckCheck className="w-3.5 h-3.5" /> Mark All Read
            </button>
            <button
              type="button"
              onClick={() => setShowPrefs((s) => !s)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
            >
              <Settings className="w-3.5 h-3.5" /> Preferences
            </button>
          </div>
        </div>

        {showPrefs && prefs && (
          <div className="mb-4 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2">
            <p className="font-semibold text-slate-800">Notification Channel Preferences</p>
            <div className="flex flex-wrap gap-4">
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={prefs.inApp}
                  onChange={(e) => handleSavePrefs({ ...prefs, inApp: e.target.checked })}
                />
                In-App Notifications
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={prefs.email}
                  onChange={(e) => handleSavePrefs({ ...prefs, email: e.target.checked })}
                />
                Email ({prefs.providersConfigured?.email ? 'Configured' : 'SMTP Not Configured'})
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={prefs.sms}
                  onChange={(e) => handleSavePrefs({ ...prefs, sms: e.target.checked })}
                />
                SMS ({prefs.providersConfigured?.sms ? 'Configured' : 'SMS Not Configured'})
              </label>
            </div>
          </div>
        )}

        {error && (
          <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <p className="text-xs text-slate-400 py-8 text-center">Loading notifications...</p>
        ) : (data?.items ?? []).length === 0 ? (
          <p className="text-xs text-slate-400 py-8 text-center">No billing notifications found</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {(data?.items ?? []).map((n) => (
              <div
                key={n._id}
                className={`py-3 px-3 rounded-lg flex items-start justify-between gap-3 ${
                  n.read ? 'bg-white' : 'bg-purple-50/50'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`text-xs font-semibold ${n.read ? 'text-slate-700' : 'text-slate-900'}`}>
                      {n.title}
                    </span>
                    <StatusBadge value={n.category} />
                    <StatusBadge value={n.priority} />
                  </div>
                  <p className="text-xs text-slate-600">{n.message}</p>
                  <p className="text-[11px] text-slate-400">{formatDateTime(n.createdAt)}</p>
                </div>
                <div className="inline-flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    title={n.read ? 'Mark as Unread' : 'Mark as Read'}
                    onClick={() => handleToggleRead(n)}
                    className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700"
                  >
                    {n.read ? <Mail className="w-3.5 h-3.5" /> : <MailOpen className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    title="Archive"
                    onClick={() => handleArchive(n._id)}
                    className="p-1.5 rounded-lg border border-slate-200 hover:bg-rose-50 text-rose-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {data && data.totalPages > 1 && (
          <div className="flex items-center justify-between mt-4 pt-3 border-t border-slate-100 text-xs text-slate-600">
            <span>Page {data.page} of {data.totalPages} ({data.total} total)</span>
            <div className="flex items-center gap-2">
              <button type="button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="px-3 py-1 rounded-lg border border-slate-300 disabled:opacity-40">Previous</button>
              <button type="button" disabled={page >= data.totalPages} onClick={() => setPage((p) => p + 1)} className="px-3 py-1 rounded-lg border border-slate-300 disabled:opacity-40">Next</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
