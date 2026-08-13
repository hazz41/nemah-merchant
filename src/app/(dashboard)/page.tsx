'use client';

import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { StatCard } from '@/components/StatCard';
import { getReservations } from '@/services/reservations';
import { getStoreById } from '@/services/stores';

function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function pctChangeTrend(current: number, previous: number): { trend: 'up' | 'down' | 'neutral'; label: string } {
  if (previous === 0) {
    return { trend: 'neutral', label: 'No data from yesterday' };
  }
  const pct = Math.round(((current - previous) / previous) * 100);
  return {
    trend: pct >= 0 ? 'up' : 'down',
    label: `${Math.abs(pct)}% vs yesterday`,
  };
}

export default function OverviewPage() {
  const { user } = useAuth();

  const { data: reservations, isLoading: reservationsLoading } = useQuery({
    queryKey: ['merchant-reservations', user?.id],
    queryFn: () => getReservations({ storeId: user?.id }),
    enabled: !!user?.id,
  });

  const { data: store } = useQuery({
    queryKey: ['store', user?.id],
    queryFn: () => getStoreById(user!.id),
    enabled: !!user?.id,
  });

  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);

  const all = reservations ?? [];
  const today = all.filter((r) => isSameDay(new Date(r.createdAt), now));
  const ystd = all.filter((r) => isSameDay(new Date(r.createdAt), yesterday));

  const bagCount = (list: typeof all) =>
    list.filter((r) => r.status !== 'cancelled').reduce((sum, r) => sum + r.items.reduce((s, i) => s + i.quantity, 0), 0);
  const revenue = (list: typeof all) =>
    list.filter((r) => r.status !== 'cancelled').reduce((sum, r) => sum + r.total, 0);

  const bagsToday = bagCount(today);
  const bagsYesterday = bagCount(ystd);
  const revenueToday = revenue(today);
  const revenueYesterday = revenue(ystd);
  const completedToday = today.filter((r) => r.status === 'completed').length;

  const completedAll = all.filter((r) => r.status === 'completed').length;
  const cancelledAll = all.filter((r) => r.status === 'cancelled').length;
  const rescueRatePercent =
    completedAll + cancelledAll > 0 ? Math.round((completedAll / (completedAll + cancelledAll)) * 100) : null;

  const bagsTrend = pctChangeTrend(bagsToday, bagsYesterday);
  const revenueTrend = pctChangeTrend(revenueToday, revenueYesterday);
  const ratingTrend =
    store && store.reviewCount > 0 ? { label: `From ${store.reviewCount} reviews` } : { label: 'No ratings yet' };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Overview</h1>
        <p className="mt-1 text-sm text-muted">Welcome back, {user?.name ?? 'your Nemah store'}</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Orders today"
          value={reservationsLoading ? '—' : bagsToday.toString()}
          trend={bagsTrend.trend}
          trendLabel={bagsTrend.label}
        />
        <StatCard
          label="Revenue today"
          value={reservationsLoading ? '—' : `${revenueToday.toFixed(2)} JOD`}
          trend={revenueTrend.trend}
          trendLabel={revenueTrend.label}
        />
        <StatCard
          label="Rescue rate"
          value={rescueRatePercent === null ? '—' : `${rescueRatePercent}%`}
          trend="neutral"
          trendLabel={`${completedToday} completed today`}
        />
        <StatCard
          label="Rating"
          value={store && store.reviewCount > 0 ? store.rating.toFixed(1) : '—'}
          trend="neutral"
          trendLabel={ratingTrend.label}
        />
      </div>
    </div>
  );
}
