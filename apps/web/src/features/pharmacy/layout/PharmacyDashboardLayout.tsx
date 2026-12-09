import type { ReactNode } from 'react';

interface PharmacyDashboardLayoutProps {
  children: ReactNode;
}

export function PharmacyDashboardLayout({ children }: PharmacyDashboardLayoutProps) {
  return (
    <main className="mx-auto w-full max-w-[1440px] space-y-6 px-4 py-4 sm:px-6 sm:py-6 lg:px-8">
      {children}
    </main>
  );
}
