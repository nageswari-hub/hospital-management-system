import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  BedDouble,
  Bell,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  CreditCard,
  Database,
  FileCheck2,
  FileText,
  FlaskConical,
  HeartPulse,
  Layers,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  Pill,
  Receipt,
  Settings,
  ShieldCheck,
  Stethoscope,
  User,
  UserCheck,
  Users,
  Video,
  X,
} from 'lucide-react';
import { ROLE_HOME, useAuth } from '../context/AuthContext';
import type { DbStatus, UserRole } from '../lib/types';

interface NavItem {
  label: string;
  to: string;
  icon: typeof LayoutDashboard;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Admin Executive', to: '/dashboard/admin', icon: ShieldCheck, roles: ['ADMIN'] },
  { label: 'Doctor Clinical', to: '/dashboard/doctor', icon: Stethoscope, roles: ['ADMIN', 'DOCTOR'] },
  { label: 'Reception & OPD', to: '/dashboard/reception', icon: CalendarClock, roles: ['ADMIN', 'RECEPTIONIST'] },
  { label: 'Nurse & Ward Beds', to: '/dashboard/nurse', icon: BedDouble, roles: ['ADMIN', 'NURSE', 'DOCTOR'] },
  { label: 'Lab & Diagnostics', to: '/dashboard/lab', icon: FlaskConical, roles: ['ADMIN', 'LAB_TECH', 'DOCTOR'] },
  { label: 'Pharmacy & Stock', to: '/dashboard/pharmacy', icon: Pill, roles: ['ADMIN', 'PHARMACIST'] },
  { label: 'Billing & Claims', to: '/dashboard/billing', icon: CreditCard, roles: ['ADMIN', 'BILLING', 'RECEPTIONIST'] },
  { label: 'Patient Portal', to: '/dashboard/patient', icon: HeartPulse, roles: ['ADMIN', 'PATIENT'] },
  { label: 'Phases & Tech Stack', to: '/architecture', icon: Layers, roles: ['ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST', 'LAB_TECH', 'PHARMACIST', 'BILLING', 'PATIENT'] },
];

const BILLING_SUBMENU: NavItem[] = [
  { label: 'Dashboard Overview', to: '/dashboard/billing', icon: LayoutDashboard, roles: ['ADMIN', 'BILLING', 'RECEPTIONIST'] },
  { label: 'Patient Billing Management', to: '/dashboard/billing/patients', icon: Users, roles: ['ADMIN', 'BILLING', 'RECEPTIONIST'] },
  { label: 'Invoice Management', to: '/dashboard/billing/invoices', icon: FileText, roles: ['ADMIN', 'BILLING', 'RECEPTIONIST'] },
  { label: 'Payment Management', to: '/dashboard/billing/payments', icon: Receipt, roles: ['ADMIN', 'BILLING', 'RECEPTIONIST'] },
  { label: 'Insurance & TPA Claims', to: '/dashboard/billing/claims', icon: FileCheck2, roles: ['ADMIN', 'BILLING', 'RECEPTIONIST'] },
  { label: 'Financial Reports & Analytics', to: '/dashboard/billing/analytics', icon: BarChart3, roles: ['ADMIN', 'BILLING'] },
  { label: 'Billing Notifications', to: '/dashboard/billing/notifications', icon: Bell, roles: ['ADMIN', 'BILLING', 'RECEPTIONIST'] },
  { label: 'Billing Settings & Security', to: '/dashboard/billing/settings', icon: Settings, roles: ['ADMIN', 'BILLING'] },
];

const PATIENT_SUBMENU: NavItem[] = [
  { label: 'Patient Dashboard', to: '/dashboard/patient', icon: LayoutDashboard, roles: ['ADMIN', 'PATIENT'] },
  { label: 'My Profile', to: '/dashboard/patient/profile', icon: User, roles: ['ADMIN', 'PATIENT'] },
  { label: 'Appointments', to: '/dashboard/patient/appointments', icon: CalendarClock, roles: ['ADMIN', 'PATIENT'] },
  { label: 'Live Queue Tracking', to: '/dashboard/patient/queue', icon: Activity, roles: ['ADMIN', 'PATIENT'] },
  { label: 'Digital Medical Records', to: '/dashboard/patient/records', icon: FileText, roles: ['ADMIN', 'PATIENT'] },
  { label: 'Lab Reports', to: '/dashboard/patient/labs', icon: FlaskConical, roles: ['ADMIN', 'PATIENT'] },
  { label: 'Prescriptions', to: '/dashboard/patient/prescriptions', icon: Pill, roles: ['ADMIN', 'PATIENT'] },
  { label: 'Online Payments & Billing', to: '/dashboard/patient/billing', icon: CreditCard, roles: ['ADMIN', 'PATIENT'] },
  { label: 'Health Monitoring', to: '/dashboard/patient/health', icon: HeartPulse, roles: ['ADMIN', 'PATIENT'] },
  { label: 'Telemedicine', to: '/dashboard/patient/telemedicine', icon: Video, roles: ['ADMIN', 'PATIENT'] },
  { label: 'Notifications', to: '/dashboard/patient/notifications', icon: Bell, roles: ['ADMIN', 'PATIENT'] },
  { label: 'Support & Feedback', to: '/dashboard/patient/support', icon: MessageSquare, roles: ['ADMIN', 'PATIENT'] },
  { label: 'Privacy & Security', to: '/dashboard/patient/privacy', icon: Lock, roles: ['ADMIN', 'PATIENT'] },
];

const ALL_ROLES: Array<{ role: UserRole; label: string }> = [
  { role: 'ADMIN', label: 'Admin' },
  { role: 'DOCTOR', label: 'Doctor' },
  { role: 'RECEPTIONIST', label: 'Reception' },
  { role: 'NURSE', label: 'Nurse' },
  { role: 'LAB_TECH', label: 'Lab Tech' },
  { role: 'PHARMACIST', label: 'Pharmacist' },
  { role: 'BILLING', label: 'Billing' },
  { role: 'PATIENT', label: 'Patient' },
];

export function AppShell({
  title,
  subtitle,
  dbStatus,
  children,
}: {
  title: string;
  subtitle?: string;
  dbStatus?: DbStatus;
  children: ReactNode;
}) {
  const { user, demoLogin, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const isBillingRoute = location.pathname.startsWith('/dashboard/billing');
  const isPatientRoute = location.pathname.startsWith('/dashboard/patient');

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [billingExpanded, setBillingExpanded] = useState(isBillingRoute);
  const [patientExpanded, setPatientExpanded] = useState(true);

  useEffect(() => {
    if (isBillingRoute) setBillingExpanded(true);
  }, [isBillingRoute]);

  const visibleNav = NAV_ITEMS.filter((item) =>
    user ? item.roles.includes(user.role) : false
  );
  const visibleBillingSubmenu = BILLING_SUBMENU.filter((item) =>
    user ? item.roles.includes(user.role) : false
  );
  const visiblePatientSubmenu = PATIENT_SUBMENU.filter((item) =>
    user ? item.roles.includes(user.role) : false
  );

  async function handleRoleSwitch(role: UserRole) {
    setSwitching(true);
    try {
      await demoLogin(role);
      navigate(ROLE_HOME[role]);
    } finally {
      setSwitching(false);
    }
  }

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-68 bg-[#0F2942] text-white flex flex-col transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="px-5 py-5 flex items-center justify-between border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-teal-500 flex items-center justify-center shadow-sm">
              <Activity className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="font-bold text-base tracking-tight">MedCore HMS</div>
              <div className="text-[11px] text-teal-300">Cloud Hospital Suite</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-slate-300 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          <div className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Dashboards & Modules
          </div>

          {visibleNav.map((item) => {
            const Icon = item.icon;

            if (item.to === '/dashboard/billing') {
              return (
                <div key={item.to} className="space-y-1">
                  <button
                    type="button"
                    aria-expanded={billingExpanded}
                    onClick={() => setBillingExpanded((prev) => !prev)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                      isBillingRoute
                        ? 'bg-teal-600/20 text-teal-200 border border-teal-500/30'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {billingExpanded ? (
                      <ChevronDown className="w-4 h-4 shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 shrink-0" />
                    )}
                  </button>

                  {billingExpanded && (
                    <div className="pl-4 pr-1 py-1 space-y-0.5 border-l border-white/15 ml-4">
                      {visibleBillingSubmenu.map((sub) => {
                        const SubIcon = sub.icon;
                        return (
                          <NavLink
                            key={sub.to}
                            to={sub.to}
                            title={sub.label}
                            end={sub.to === '/dashboard/billing'}
                            onClick={() => setSidebarOpen(false)}
                            className={({ isActive }) =>
                              `flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                                isActive
                                  ? 'bg-teal-600 text-white shadow-xs'
                                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
                              }`
                            }
                          >
                            <SubIcon className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{sub.label}</span>
                          </NavLink>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            }

            if (item.to === '/dashboard/patient') {
              return (
                <div key={item.to} className="space-y-1">
                  <button
                    type="button"
                    aria-expanded={patientExpanded}
                    onClick={() => setPatientExpanded((prev) => !prev)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                      isPatientRoute
                        ? 'bg-teal-600/20 text-teal-200 border border-teal-500/30'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {patientExpanded ? (
                      <ChevronDown className="w-4 h-4 shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 shrink-0" />
                    )}
                  </button>

                  {patientExpanded && (
                    <div className="pl-4 pr-1 py-1 space-y-0.5 border-l border-white/15 ml-4">
                      {visiblePatientSubmenu.map((sub) => {
                        const SubIcon = sub.icon;
                        return (
                          <NavLink
                            key={sub.to}
                            to={sub.to}
                            title={sub.label}
                            end={sub.to === '/dashboard/patient'}
                            onClick={() => setSidebarOpen(false)}
                            className={({ isActive }) =>
                              `flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                                isActive
                                  ? 'bg-teal-600 text-white shadow-xs'
                                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
                              }`
                            }
                          >
                            <SubIcon className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{sub.label}</span>
                          </NavLink>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            }

            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-teal-600 text-white shadow-xs'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* Quick Demo Role Switcher */}
        <div className="p-3 border-t border-white/10 bg-black/15">
          <div className="flex items-center gap-1.5 px-2 pb-2 text-[10px] font-semibold uppercase tracking-wider text-teal-300">
            <UserCheck className="w-3.5 h-3.5" />
            Quick Dashboard Switcher
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {ALL_ROLES.map((roleItem) => (
              <button
                key={roleItem.role}
                type="button"
                disabled={switching}
                onClick={() => handleRoleSwitch(roleItem.role)}
                className={`px-2 py-1.5 rounded-lg text-[11px] font-medium text-left transition-colors ${
                  user?.role === roleItem.role
                    ? 'bg-teal-500 text-white'
                    : 'bg-white/10 text-slate-200 hover:bg-white/20'
                }`}
              >
                {roleItem.label}
              </button>
            ))}
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-lg font-bold text-slate-900 truncate">{title}</h1>
              {subtitle && (
                <p className="text-xs text-slate-500 truncate">{subtitle}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border ${
                dbStatus?.mode === 'atlas'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-sky-50 text-sky-700 border-sky-200'
              }`}
              title={
                dbStatus?.host
                  ? `${dbStatus.database ?? 'hospital_management'} @ ${dbStatus.host} (${dbStatus.readyState})`
                  : 'MongoDB Connected'
              }
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  dbStatus?.readyState === 'connected'
                    ? 'bg-emerald-500 animate-pulse'
                    : 'bg-amber-400'
                }`}
              />
              <Database className="w-3.5 h-3.5" />
              <span>
                {dbStatus?.mode === 'atlas'
                  ? 'MongoDB Atlas Cloud'
                  : dbStatus?.mode === 'local'
                    ? 'MongoDB Local'
                    : 'MongoDB ReplicaSet (Sandbox)'}
              </span>
            </div>

            {user && (
              <div className="flex items-center gap-2.5 pl-2 border-l border-slate-200">
                <div className="text-right hidden md:block">
                  <div className="text-xs font-semibold text-slate-900">
                    {user.fullName}
                  </div>
                  <div className="text-[11px] text-teal-700 font-medium">
                    {user.role}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    navigate('/login');
                  }}
                  className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                  title="Sign out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 space-y-6 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}