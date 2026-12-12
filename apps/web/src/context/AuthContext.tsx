import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import { apiRequest } from '../lib/api';
import type { AuthUser, UserRole } from '../lib/types';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  demoLogin: (role: UserRole) => Promise<AuthUser>;
  registerPatient: (details: Record<string, string>) => Promise<AuthUser>;
  refreshUser: () => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const ROLE_HOME: Record<UserRole, string> = {
  ADMIN: '/dashboard/admin',
  DOCTOR: '/dashboard/doctor',
  RECEPTIONIST: '/dashboard/reception',
  NURSE: '/dashboard/nurse',
  LAB_TECH: '/dashboard/lab',
  PHARMACIST: '/dashboard/pharmacy',
  BILLING: '/dashboard/billing',
  PATIENT: '/dashboard/patient',
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => {
    const raw = localStorage.getItem('hms_user');
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  });
  const [loading, setLoading] = useState<boolean>(!!localStorage.getItem('hms_token'));

  useEffect(() => {
    const token = localStorage.getItem('hms_token');
    if (!token) {
      setLoading(false);
      return;
    }
    apiRequest<AuthUser>('/auth/me')
      .then((me) => {
        setUser(me);
        localStorage.setItem('hms_user', JSON.stringify(me));
      })
      .catch(() => {
        localStorage.removeItem('hms_token');
        localStorage.removeItem('hms_user');
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  async function login(email: string, password: string): Promise<AuthUser> {
    const data = await apiRequest<{ token: string; user: AuthUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    localStorage.setItem('hms_token', data.token);
    localStorage.setItem('hms_user', JSON.stringify(data.user));
    setUser(data.user);
    return data.user;
  }

  async function demoLogin(role: UserRole): Promise<AuthUser> {
    const data = await apiRequest<{ token: string; user: AuthUser }>('/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ role }),
    });
    localStorage.setItem('hms_token', data.token);
    localStorage.setItem('hms_user', JSON.stringify(data.user));
    setUser(data.user);
    return data.user;
  }

  async function registerPatient(details: Record<string, string>): Promise<AuthUser> {
    const data = await apiRequest<{ token: string; user: AuthUser }>('/auth/register-patient', {
      method: 'POST',
      body: JSON.stringify(details),
    });
    localStorage.setItem('hms_token', data.token);
    localStorage.setItem('hms_user', JSON.stringify(data.user));
    setUser(data.user);
    return data.user;
  }

  async function refreshUser(): Promise<void> {
    const me = await apiRequest<AuthUser>('/auth/me');
    localStorage.setItem('hms_user', JSON.stringify(me));
    setUser(me);
  }

  function logout() {
    if (localStorage.getItem('hms_token')) {
      void apiRequest('/auth/logout', { method: 'POST' }).catch(() => {});
    }
    localStorage.removeItem('hms_token');
    localStorage.removeItem('hms_user');
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, demoLogin, registerPatient, refreshUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
