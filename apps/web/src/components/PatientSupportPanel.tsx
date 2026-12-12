import { useEffect, useState, type FormEvent } from 'react';
import { apiRequest, formatDateTime } from '../lib/api';
import { StatusBadge } from './StatusBadge';

interface SupportRequest {
  _id: string;
  category: 'APPOINTMENT' | 'BILLING' | 'MEDICAL_RECORD' | 'OTHER';
  subject: string;
  message: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
  createdAt: string;
}

export function PatientSupportPanel() {
  const [requests, setRequests] = useState<SupportRequest[]>([]);
  const [category, setCategory] = useState<SupportRequest['category']>('OTHER');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  async function load() {
    setError('');
    try {
      setRequests(await apiRequest<SupportRequest[]>('/patients/support-requests'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load support requests');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setFeedback('');
    try {
      await apiRequest('/patients/support-requests', {
        method: 'POST',
        body: JSON.stringify({ category, subject: subject.trim(), message: message.trim() }),
      });
      setSubject('');
      setMessage('');
      setFeedback('Your request was submitted.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit support request');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}
      {feedback && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">{feedback}</div>}
      <form onSubmit={submit} className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900">Contact patient support</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium text-slate-700">Category
            <select value={category} onChange={(e) => setCategory(e.target.value as SupportRequest['category'])} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2">
              <option value="APPOINTMENT">Appointment</option><option value="BILLING">Billing</option><option value="MEDICAL_RECORD">Medical record</option><option value="OTHER">Other</option>
            </select>
          </label>
          <label className="text-xs font-medium text-slate-700">Subject
            <input required minLength={3} maxLength={120} value={subject} onChange={(e) => setSubject(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
          </label>
        </div>
        <label className="block text-xs font-medium text-slate-700">Details
          <textarea required minLength={10} maxLength={2000} rows={4} value={message} onChange={(e) => setMessage(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
        </label>
        <button disabled={saving} className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">{saving ? 'Submitting...' : 'Submit request'}</button>
      </form>
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">My support requests</h2>
        {loading ? <p className="text-xs text-slate-500">Loading requests...</p> : requests.length === 0 ? <p className="text-xs text-slate-500">No support requests yet.</p> : (
          <div className="space-y-2">{requests.map((request) => (
            <article key={request._id} className="rounded-lg border border-slate-100 p-3">
              <div className="flex items-center justify-between gap-2"><strong className="text-xs text-slate-900">{request.subject}</strong><StatusBadge value={request.status} /></div>
              <p className="mt-1 text-[11px] text-slate-600">{request.message}</p>
              <p className="mt-1 text-[10px] text-slate-400">{request.category.replace('_', ' ')} • {formatDateTime(request.createdAt)}</p>
            </article>
          ))}</div>
        )}
      </section>
    </div>
  );
}
