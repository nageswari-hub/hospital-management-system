import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ROLE_HOME, useAuth } from '../context/AuthContext';

const INITIAL_DETAILS = {
  fullName: '',
  email: '',
  password: '',
  phone: '',
  dateOfBirth: '',
  gender: '',
  bloodGroup: '',
  address: '',
  emergencyName: '',
  emergencyRelation: '',
  emergencyPhone: '',
};

export function PatientRegistrationPage() {
  const { registerPatient } = useAuth();
  const navigate = useNavigate();
  const [details, setDetails] = useState(INITIAL_DETAILS);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const user = await registerPatient(details);
      navigate(ROLE_HOME[user.role], { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Patient registration failed');
    } finally {
      setBusy(false);
    }
  }

  function update(field: keyof typeof INITIAL_DETAILS, value: string) {
    setDetails((current) => ({ ...current, [field]: value }));
  }

  return (
    <main className="min-h-screen bg-slate-50 p-4 sm:p-8">
      <form onSubmit={handleSubmit} className="mx-auto max-w-2xl space-y-4 rounded-2xl bg-white p-6 shadow-sm">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Create patient account</h1>
          <p className="mt-1 text-xs text-slate-500">Your account is linked to your personal patient portal.</p>
        </div>
        {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium text-slate-700">Full name<input required minLength={2} maxLength={120} value={details.fullName} onChange={(e) => update('fullName', e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
          <label className="text-xs font-medium text-slate-700">Email<input required type="email" value={details.email} onChange={(e) => update('email', e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
          <label className="text-xs font-medium text-slate-700">Password<input required type="password" minLength={8} value={details.password} onChange={(e) => update('password', e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
          <label className="text-xs font-medium text-slate-700">Phone<input required type="tel" value={details.phone} onChange={(e) => update('phone', e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
          <label className="text-xs font-medium text-slate-700">Date of birth<input required type="date" max={new Date().toISOString().slice(0, 10)} value={details.dateOfBirth} onChange={(e) => update('dateOfBirth', e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
          <label className="text-xs font-medium text-slate-700">Gender<select required value={details.gender} onChange={(e) => update('gender', e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"><option value="">Select</option><option value="FEMALE">Female</option><option value="MALE">Male</option><option value="OTHER">Other</option></select></label>
          <label className="text-xs font-medium text-slate-700">Blood group<select required value={details.bloodGroup} onChange={(e) => update('bloodGroup', e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"><option value="">Select</option>{['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((group) => <option key={group}>{group}</option>)}</select></label>
          <label className="text-xs font-medium text-slate-700">Address<input required minLength={3} value={details.address} onChange={(e) => update('address', e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
          <label className="text-xs font-medium text-slate-700">Emergency contact name<input required minLength={2} value={details.emergencyName} onChange={(e) => update('emergencyName', e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
          <label className="text-xs font-medium text-slate-700">Emergency relation<input required minLength={2} value={details.emergencyRelation} onChange={(e) => update('emergencyRelation', e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
          <label className="text-xs font-medium text-slate-700">Emergency phone<input required type="tel" value={details.emergencyPhone} onChange={(e) => update('emergencyPhone', e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
        </div>
        <button disabled={busy} className="w-full rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
          {busy ? 'Creating account...' : 'Create account'}
        </button>
        <p className="text-center text-xs text-slate-500"><Link to="/login" className="font-semibold text-teal-700 hover:underline">Back to sign in</Link></p>
      </form>
    </main>
  );
}
