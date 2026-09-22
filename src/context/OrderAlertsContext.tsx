'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from './AuthContext';
import { subscribeToStoreReservations } from '@/services/reservations';
import { playOrderChime, unlockOrderChime } from '@/lib/orderChime';
import { Reservation } from '@/types';

export interface OrderAlert {
  id: string;
  customerName: string;
  itemCount: number;
  total: number;
}

interface OrderAlertsValue {
  /** Orders placed and still awaiting the merchant's accept/decline. */
  pendingCount: number;
  alerts: OrderAlert[];
  dismissAlert: (id: string) => void;
}

const OrderAlertsContext = createContext<OrderAlertsValue | null>(null);

// Matches the root layout's metadata title, which this prefixes with a count.
const BASE_TITLE = 'Nemah — Restaurant Dashboard';
const MAX_VISIBLE_ALERTS = 4;

function toAlert(reservation: Reservation): OrderAlert {
  const items = reservation.items ?? [];
  return {
    id: reservation.id,
    customerName: reservation.customerName || 'Customer',
    itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
    total: reservation.total,
  };
}

/**
 * Holds the merchant's live reservation subscription: it raises the chime and
 * toast for genuinely new orders, and keeps the count the sidebar badge and
 * tab title show.
 */
export function OrderAlertsProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const [pendingCount, setPendingCount] = useState(0);
  const [alerts, setAlerts] = useState<OrderAlert[]>([]);
  // Ids from an earlier snapshot. Null until the first one lands, since that
  // one is the existing backlog rather than a burst of new arrivals.
  const seenIds = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (!user?.id) return;
    seenIds.current = null;

    const unsubscribe = subscribeToStoreReservations(user.id, (reservations) => {
      // Feeds the same cache key the Overview and Orders pages already read,
      // so both go live without changing how they fetch.
      queryClient.setQueryData(['merchant-reservations', user.id], reservations);

      const placed = reservations.filter((r) => r.status === 'placed');
      setPendingCount(placed.length);

      const seen = seenIds.current;
      if (seen === null) {
        seenIds.current = new Set(reservations.map((r) => r.id));
        return;
      }

      const arrivals = placed.filter((r) => !seen.has(r.id));
      for (const reservation of reservations) seen.add(reservation.id);

      if (arrivals.length > 0) {
        playOrderChime();
        setAlerts((current) => [...arrivals.map(toAlert), ...current].slice(0, MAX_VISIBLE_ALERTS));
      }
    });

    return unsubscribe;
  }, [user?.id, queryClient]);

  // Re-applied on navigation too: the App Router re-asserts the route's
  // metadata title on a client-side nav, which would drop the count prefix.
  useEffect(() => {
    document.title = pendingCount > 0 ? `(${pendingCount}) ${BASE_TITLE}` : BASE_TITLE;
  }, [pendingCount, pathname]);

  useEffect(() => {
    window.addEventListener('pointerdown', unlockOrderChime, { once: true });
    window.addEventListener('keydown', unlockOrderChime, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlockOrderChime);
      window.removeEventListener('keydown', unlockOrderChime);
    };
  }, []);

  const dismissAlert = useCallback((id: string) => {
    setAlerts((current) => current.filter((alert) => alert.id !== id));
  }, []);

  return (
    <OrderAlertsContext.Provider value={{ pendingCount, alerts, dismissAlert }}>
      {children}
    </OrderAlertsContext.Provider>
  );
}

/** Live new-order alerts and pending count. Must be used inside <OrderAlertsProvider>. */
export function useOrderAlerts(): OrderAlertsValue {
  const ctx = useContext(OrderAlertsContext);
  if (!ctx) {
    throw new Error('useOrderAlerts must be used within an <OrderAlertsProvider>');
  }
  return ctx;
}
