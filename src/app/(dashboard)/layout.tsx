'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { OrderAlertsProvider } from '@/context/OrderAlertsContext';
import { Sidebar } from '@/components/Sidebar';
import { OrderToasts } from '@/components/OrderToasts';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { user, loading } = useAuth();

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
    }
  }, [loading, user, router]);

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <p className="text-sm text-muted">Loading…</p>
      </div>
    );
  }

  if (!user) {
    // Redirecting via the effect above — render nothing in the meantime.
    return null;
  }

  return (
    <OrderAlertsProvider>
      <div className="flex flex-1">
        <Sidebar />
        <main className="flex-1 overflow-y-auto p-8">{children}</main>
      </div>
      <OrderToasts />
    </OrderAlertsProvider>
  );
}
