import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import type { ReactNode } from 'react';
import { AuthProvider, ROLE_HOME, useAuth } from './context/AuthContext';
import type { UserRole } from './lib/types';
import { LoginPage } from './pages/LoginPage';
import { PatientRegistrationPage } from './pages/PatientRegistrationPage';
import { AdminDashboard } from './pages/AdminDashboard';
import { DoctorDashboard } from './pages/DoctorDashboard';
import { ReceptionDashboard } from './pages/ReceptionDashboard';
import { NurseDashboard } from './pages/NurseDashboard';
import { LabDashboard } from './pages/LabDashboard';
import { PharmacyDashboard } from './pages/PharmacyDashboard';
import { BillingDashboard } from './pages/BillingDashboard';
import { PatientDashboard } from './pages/PatientDashboard';
import { PhasesArchitecturePage } from './pages/PhasesArchitecturePage';

function ProtectedRoute({
  children,
  roles,
}: {
  children: ReactNode;
  roles?: UserRole[];
}) {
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
          <Route path="/register" element={<PatientRegistrationPage />} />
          <Route path="/" element={<HomeRedirect />} />

          <Route
            path="/dashboard/admin"
            element={
              <ProtectedRoute roles={['ADMIN']}>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/doctor"
            element={
              <ProtectedRoute roles={['ADMIN', 'DOCTOR']}>
                <DoctorDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/reception"
            element={
              <ProtectedRoute roles={['ADMIN', 'RECEPTIONIST']}>
                <ReceptionDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/nurse"
            element={
              <ProtectedRoute roles={['ADMIN', 'NURSE', 'DOCTOR']}>
                <NurseDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/lab"
            element={
              <ProtectedRoute roles={['ADMIN', 'LAB_TECH']}>
                <LabDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/pharmacy"
            element={
              <ProtectedRoute roles={['ADMIN', 'PHARMACIST']}>
                <PharmacyDashboard />
              </ProtectedRoute>
            }
          />

          <Route
            path="/dashboard/billing"
            element={
              <ProtectedRoute roles={['ADMIN', 'BILLING', 'RECEPTIONIST']}>
                <BillingDashboard section="overview" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/billing/patients"
            element={
              <ProtectedRoute roles={['ADMIN', 'BILLING', 'RECEPTIONIST']}>
                <BillingDashboard section="patient-billing" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/billing/invoices"
            element={
              <ProtectedRoute roles={['ADMIN', 'BILLING', 'RECEPTIONIST']}>
                <BillingDashboard section="invoices" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/billing/payments"
            element={
              <ProtectedRoute roles={['ADMIN', 'BILLING', 'RECEPTIONIST']}>
                <BillingDashboard section="payments" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/billing/claims"
            element={
              <ProtectedRoute roles={['ADMIN', 'BILLING', 'RECEPTIONIST']}>
                <BillingDashboard section="claims" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/billing/analytics"
            element={
              <ProtectedRoute roles={['ADMIN', 'BILLING']}>
                <BillingDashboard section="analytics" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/billing/notifications"
            element={
              <ProtectedRoute roles={['ADMIN', 'BILLING', 'RECEPTIONIST']}>
                <BillingDashboard section="notifications" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/billing/settings"
            element={
              <ProtectedRoute roles={['ADMIN', 'BILLING']}>
                <BillingDashboard section="settings" />
              </ProtectedRoute>
            }
          />

          <Route
            path="/dashboard/patient"
            element={
              <ProtectedRoute roles={['PATIENT']}>
                <PatientDashboard section="overview" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/patient/profile"
            element={
              <ProtectedRoute roles={['PATIENT']}>
                <PatientDashboard section="profile" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/patient/appointments"
            element={
              <ProtectedRoute roles={['PATIENT']}>
                <PatientDashboard section="appointments" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/patient/queue"
            element={
              <ProtectedRoute roles={['PATIENT']}>
                <PatientDashboard section="queue" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/patient/records"
            element={
              <ProtectedRoute roles={['PATIENT']}>
                <PatientDashboard section="records" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/patient/labs"
            element={
              <ProtectedRoute roles={['PATIENT']}>
                <PatientDashboard section="labs" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/patient/prescriptions"
            element={
              <ProtectedRoute roles={['PATIENT']}>
                <PatientDashboard section="prescriptions" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/patient/billing"
            element={
              <ProtectedRoute roles={['PATIENT']}>
                <PatientDashboard section="billing" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/patient/health"
            element={
              <ProtectedRoute roles={['PATIENT']}>
                <PatientDashboard section="health" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/patient/telemedicine"
            element={
              <ProtectedRoute roles={['PATIENT']}>
                <PatientDashboard section="telemedicine" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/patient/notifications"
            element={
              <ProtectedRoute roles={['PATIENT']}>
                <PatientDashboard section="notifications" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/patient/support"
            element={
              <ProtectedRoute roles={['PATIENT']}>
                <PatientDashboard section="support" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/patient/privacy"
            element={
              <ProtectedRoute roles={['PATIENT']}>
                <PatientDashboard section="privacy" />
              </ProtectedRoute>
            }
          />

          <Route
            path="/architecture"
            element={
              <ProtectedRoute>
                <PhasesArchitecturePage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;