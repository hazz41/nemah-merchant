'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Ticket, Clock } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { cancelReservation, getReservations, updateReservationStatus } from '@/services/reservations';
import { Reservation, ReservationStatus } from '@/types';

function ReservationCard({
  reservation,
  onAccept,
  onReject,
  onAdvance,
}: {
  reservation: Reservation;
  onAccept: (id: string) => void;
  onReject: (id: string) => void;
  onAdvance: (id: string, next: ReservationStatus) => void;
}) {
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 rounded-lg bg-brand px-2.5 py-1 text-white">
          <Ticket size={14} />
          <span className="text-sm font-semibold">{reservation.pickupCode}</span>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-muted">
          <Clock size={12} />
          {new Date(reservation.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </div>
      </div>

      <div>
        <h3 className="text-sm font-semibold text-ink">Customer</h3>
        <p className="mt-1 text-sm text-ink">{reservation.customerName || 'Customer'}</p>
        <p className="text-sm text-muted">{reservation.pickupWindow || '—'}</p>
      </div>

      <div className="border-t border-border pt-4">
        <h3 className="text-sm font-semibold text-ink">Items</h3>
        <div className="mt-2 flex flex-col gap-2">
          {reservation.items.map((item) => (
            <div key={item.bagId} className="flex items-start gap-3 text-sm">
              <span className="w-8 font-medium text-brand">{item.quantity}×</span>
              <span className="flex-1 text-ink">{item.name}</span>
              <span className="font-medium text-ink">JOD {(item.price * item.quantity).toFixed(2)}</span>
            </div>
          ))}
        </div>
      </div>

      {reservation.notes && (
        <div className="border-t border-border pt-4">
          <h3 className="text-sm font-semibold text-ink">Special instructions</h3>
          <p className="mt-1 text-sm italic text-muted">&quot;{reservation.notes}&quot;</p>
        </div>
      )}

      <div className="flex items-center justify-between border-t border-border pt-4">
        <span className="text-lg font-semibold text-ink">Total</span>
        <span className="text-lg font-semibold text-brand">JOD {reservation.total.toFixed(2)}</span>
      </div>

      {reservation.status === 'placed' && (
        <div className="flex gap-3">
          <button
            onClick={() => onReject(reservation.id)}
            className="flex-1 rounded-lg border border-error px-4 py-2.5 text-sm font-semibold text-error transition-colors hover:bg-error/5"
          >
            Decline
          </button>
          <button
            onClick={() => onAccept(reservation.id)}
            className="flex-1 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
          >
            Accept
          </button>
        </div>
      )}

      {/* Once accepted, the only thing left is handing it over. 'ready' is a
          legacy status from before that middle step was removed — in-flight
          reservations on it still need a way to be closed out. */}
      {(reservation.status === 'preparing' || reservation.status === 'ready') && (
        <button
          onClick={() => onAdvance(reservation.id, 'completed')}
          className="w-full rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
        >
          Picked up
        </button>
      )}
    </div>
  );
}

export default function OrdersPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: reservations, isLoading } = useQuery({
    queryKey: ['merchant-reservations', user?.id],
    queryFn: () => getReservations({ storeId: user?.id }),
    enabled: !!user?.id,
  });

  const updateStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: ReservationStatus }) => updateReservationStatus(id, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['merchant-reservations'] });
    },
  });

  // Rejecting goes through cancelReservation, not a bare status write, so the
  // bags the customer had reserved go back on sale.
  const rejectMutation = useMutation({
    mutationFn: (id: string) => cancelReservation(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['merchant-reservations'] });
      queryClient.invalidateQueries({ queryKey: ['merchant-listings'] });
    },
  });

  const activeReservations = (reservations ?? []).filter((o) => o.status !== 'completed' && o.status !== 'cancelled');

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold text-ink">Incoming Orders</h1>

      {isLoading ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : activeReservations.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-surface py-16 text-center">
          <Ticket size={32} className="text-muted" />
          <p className="font-medium text-ink">All caught up</p>
          <p className="text-sm text-muted">New reservations will show up here.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {activeReservations.map((reservation) => (
            <ReservationCard
              key={reservation.id}
              reservation={reservation}
              onAccept={(id) => updateStatusMutation.mutate({ id, status: 'preparing' })}
              onReject={(id) => rejectMutation.mutate(id)}
              onAdvance={(id, status) => updateStatusMutation.mutate({ id, status })}
            />
          ))}
        </div>
      )}
    </div>
  );
}
