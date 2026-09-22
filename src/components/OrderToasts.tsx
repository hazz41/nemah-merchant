'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { Ticket, X } from 'lucide-react';
import { OrderAlert, useOrderAlerts } from '@/context/OrderAlertsContext';

const DISMISS_AFTER_MS = 10000;

export function OrderToasts() {
  const { alerts, dismissAlert } = useOrderAlerts();

  if (alerts.length === 0) return null;

  return (
    <div className="fixed top-4 right-4 z-50 flex w-80 flex-col gap-2">
      {alerts.map((alert) => (
        <OrderToast key={alert.id} alert={alert} dismiss={dismissAlert} />
      ))}
    </div>
  );
}

function OrderToast({ alert, dismiss }: { alert: OrderAlert; dismiss: (id: string) => void }) {
  useEffect(() => {
    const timer = setTimeout(() => dismiss(alert.id), DISMISS_AFTER_MS);
    return () => clearTimeout(timer);
  }, [alert.id, dismiss]);

  return (
    <div className="flex items-start gap-3 rounded-xl border border-border bg-surface p-4 shadow-lg">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-light">
        <Ticket size={18} className="text-brand" />
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-ink">New order</p>
        <p className="truncate text-sm text-muted">
          {alert.customerName} · {alert.itemCount} {alert.itemCount === 1 ? 'bag' : 'bags'} · JOD{' '}
          {alert.total.toFixed(2)}
        </p>
        <Link
          href="/orders"
          onClick={() => dismiss(alert.id)}
          className="mt-1 inline-block text-sm font-semibold text-brand hover:underline"
        >
          View order
        </Link>
      </div>

      <button
        type="button"
        onClick={() => dismiss(alert.id)}
        aria-label="Dismiss notification"
        className="shrink-0 text-muted transition-colors hover:text-ink"
      >
        <X size={16} />
      </button>
    </div>
  );
}
