import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  BedDouble,
  CalendarClock,
  CreditCard,
  Database,
  Eye,
  EyeOff,
  FlaskConical,
  HeartPulse,
  Pill,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import { ROLE_HOME, useAuth } from '../context/AuthContext';
import type { UserRole } from '../lib/types';

const DEMO_CARDS: Array<{
  role: UserRole;
  title: string;
  desc: string;
  email: string;
  icon: typeof ShieldCheck;
  color: string;
}> = [
  { role: 'ADMIN', title: 'Hospital Admin', desc: 'KPIs, Staff, Wards, Audit & Atlas Health', email: 'admin@medcorehms.com', icon: ShieldCheck, color: 'bg-slate-900' },
  { role: 'DOCTOR', title: 'Doctor Clinical', desc: 'Queue, Diagnosis, E-Rx & Lab Orders', email: 'doctor@medcorehms.com', icon: Stethoscope, color: 'bg-teal-600' },
  { role: 'RECEPTIONIST', title: 'Reception & OPD', desc: 'Patient Registration & Token Queue', email: 'reception@medcorehms.com', icon: CalendarClock, color: 'bg-indigo-600' },
  { role: 'NURSE', title: 'Nurse & Wards', desc: 'Bed Allocation, Discharge & Vitals', email: 'nurse@medcorehms.com', icon: BedDouble, color: 'bg-sky-600' },
  { role: 'LAB_TECH', title: 'Lab & Diagnostics', desc: 'Sample Workflow & Critical Flags', email: 'lab@medcorehms.com', icon: FlaskConical, color: 'bg-amber-600' },
  { role: 'PHARMACIST', title: 'Pharmacy & Stock', desc: 'Rx Dispensing & Batch Inventory', email: 'pharmacy@medcorehms.com', icon: Pill, color: 'bg-emerald-600' },
  { role: 'BILLING', title: 'Billing & Claims', desc: 'Invoices, Payments & Insurance', email: 'billing@medcorehms.com', icon: CreditCard, color: 'bg-violet-600' },
  { role: 'PATIENT', title: 'Patient Portal', desc: 'My Visits, Reports, Rx & Payments', email: 'patient@medcorehms.com', icon: HeartPulse, color: 'bg-rose-600' },
];

export function LoginPage() {
  const { login, demoLogin } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('admin@medcorehms.com');
  const [password, setPassword] = useState('Hospital@123');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const user = await login(email, password);
      navigate(ROLE_HOME[user.role]);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDemo(role: UserRole) {
    setError('');
    setBusy(true);
    try {
      const user = await demoLogin(role);
      navigate(ROLE_HOME[user.role]);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0B1F33] via-[#0F2942] to-[#0D4A4E] flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Login Form */}
        <div className="lg:col-span-5 bg-white rounded-2xl p-7 shadow-2xl flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-6">
              <div className="w-11 h-11 rounded-xl bg-teal-600 flex items-center justify-center text-white shadow-sm">
                <Activity className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-slate-900">MedCore HMS</h1>
                <p className="text-xs text-slate-500">Multi-Dashboard Hospital Management System</p>
              </div>
            </div>

            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-medium mb-6">
              <Database className="w-3.5 h-3.5" />
              MongoDB Atlas Cloud Architecture • 8 Role Portals
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Staff / Patient Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-xl bg-[#0F2942] hover:bg-slate-800 text-white text-sm font-semibold transition-colors disabled:opacity-60"
              >
                {busy ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
            <p className="text-center text-xs text-slate-500 mt-4">
              New patient?{' '}
              <button
                type="button"
                onClick={() => navigate('/register')}
                className="font-semibold text-teal-700 hover:underline"
              >
                Create a patient account
              </button>
            </p>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 text-xs text-slate-500">
            Default demo password for all seeded accounts: <code className="font-mono text-slate-800">Hospital@123</code>
          </div>
        </div>

        {/* Right: 8 Role Dashboard Launchers */}
        <div className="lg:col-span-7 bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-6 sm:p-7 text-white flex flex-col justify-between">
          <div>
            <h2 className="text-lg font-bold">Instant Role Dashboard Launcher</h2>
            <p className="text-xs text-slate-300 mt-1">
              Click any hospital role below to sign in with RBAC permissions and explore its dedicated dashboard.
            </p>

            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {DEMO_CARDS.map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.role}
                    type="button"
                    disabled={busy}
                    onClick={() => handleDemo(card.role)}
                    className="group text-left p-4 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 transition-all flex items-start gap-3"
                  >
                    <div className={`p-2.5 rounded-lg ${card.color} text-white shrink-0`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white group-hover:text-teal-200">
                        {card.title}
                      </div>
                      <div className="text-[11px] text-slate-300 mt-0.5">{card.desc}</div>
                      <div className="text-[10px] text-teal-300/90 mt-1 font-mono truncate">{card.email}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-5 text-[11px] text-slate-300 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/10">
            <span>React 19 + TypeScript + Express + Mongoose ODM</span>
            <span>Atomic MongoDB Transactions Enabled</span>
          </div>
        </div>
      </div>
    </div>
  );
}
