import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import type { ReactNode } from 'react';
import { AuthProvider, ROLE_HOME, useAuth } from './context/AuthContext';
import type { UserRole } from './lib/types';
import { LoginPage } from './pages/LoginPage';
import { AdminDashboard } from './pages/AdminDashboard';
import { DoctorDashboard } from './pages/DoctorDashboard';
import { ReceptionDashboard } from './pages/ReceptionDashboard';
import { NurseDashboard } from './pages/NurseDashboard';
import { LabDashboard } from './pages/LabDashboard';
import { PharmacyDashboard } from './pages/PharmacyDashboard';
import { BillingDashboard } from './pages/BillingDashboard';
import { PatientDashboard } from './pages/PatientDashboard';
import { PhasesArchitecturePage } from './pages/PhasesArchitecturePage';

function ProtectedRoute({ children, roles }: { children: ReactNode; roles?: UserRole[] }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
        Loading MedCore HMS...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) {
    return <Navigate to={ROLE_HOME[user.role]} replace />;
  }
  return <>{children}</>;
}

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={ROLE_HOME[user.role]} replace />;
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/dashboard/admin" element={<ProtectedRoute><AdminDashboard /></ProtectedRoute>} />
          <Route path="/dashboard/doctor" element={<ProtectedRoute><DoctorDashboard /></ProtectedRoute>} />
          <Route path="/dashboard/reception" element={<ProtectedRoute><ReceptionDashboard /></ProtectedRoute>} />
          <Route path="/dashboard/nurse" element={<ProtectedRoute><NurseDashboard /></ProtectedRoute>} />
          <Route path="/dashboard/lab" element={<ProtectedRoute><LabDashboard /></ProtectedRoute>} />
          <Route path="/dashboard/pharmacy" element={<ProtectedRoute><PharmacyDashboard /></ProtectedRoute>} />
          <Route path="/dashboard/billing" element={<ProtectedRoute roles={['ADMIN', 'BILLING', 'RECEPTIONIST']}><BillingDashboard section="overview" /></ProtectedRoute>} />
          <Route path="/dashboard/billing/patients" element={<ProtectedRoute roles={['ADMIN', 'BILLING', 'RECEPTIONIST']}><BillingDashboard section="patient-billing" /></ProtectedRoute>} />
          <Route path="/dashboard/billing/invoices" element={<ProtectedRoute roles={['ADMIN', 'BILLING', 'RECEPTIONIST']}><BillingDashboard section="invoices" /></ProtectedRoute>} />
          <Route path="/dashboard/billing/payments" element={<ProtectedRoute roles={['ADMIN', 'BILLING', 'RECEPTIONIST']}><BillingDashboard section="payments" /></ProtectedRoute>} />
          <Route path="/dashboard/billing/claims" element={<ProtectedRoute roles={['ADMIN', 'BILLING', 'RECEPTIONIST']}><BillingDashboard section="claims" /></ProtectedRoute>} />
          <Route path="/dashboard/billing/analytics" element={<ProtectedRoute roles={['ADMIN', 'BILLING']}><BillingDashboard section="analytics" /></ProtectedRoute>} />
          <Route path="/dashboard/billing/notifications" element={<ProtectedRoute roles={['ADMIN', 'BILLING', 'RECEPTIONIST']}><BillingDashboard section="notifications" /></ProtectedRoute>} />
          <Route path="/dashboard/billing/settings" element={<ProtectedRoute roles={['ADMIN', 'BILLING']}><BillingDashboard section="settings" /></ProtectedRoute>} />
          <Route path="/dashboard/patient" element={<ProtectedRoute><PatientDashboard /></ProtectedRoute>} />
          <Route path="/architecture" element={<ProtectedRoute><PhasesArchitecturePage /></ProtectedRoute>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
