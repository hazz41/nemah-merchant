'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { BarChart3, RefreshCw } from 'lucide-react';
import { Bar, BarChart, ResponsiveContainer, XAxis, YAxis, Tooltip } from 'recharts';
import { useAuth } from '@/context/AuthContext';
import { getReservations } from '@/services/reservations';
import { backfillMonthlySales, getMonthlySales } from '@/services/monthlySales';

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export default function AnalyticsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: reservations, isLoading } = useQuery({
    queryKey: ['merchant-reservations', user?.id],
    queryFn: () => getReservations({ storeId: user?.id }),
    enabled: !!user?.id,
  });

  const { data: monthlySales, isLoading: monthlyLoading } = useQuery({
    queryKey: ['monthly-sales', user?.id],
    queryFn: () => getMonthlySales(user!.id, 6),
    enabled: !!user?.id,
  });

  const backfillMutation = useMutation({
    mutationFn: () => backfillMonthlySales(user!.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['monthly-sales', user?.id] });
    },
  });

  const active = (reservations ?? []).filter((r) => r.status !== 'cancelled');

  const barData = Array.from({ length: 7 }, (_, i) => {
    const day = new Date();
    day.setDate(day.getDate() - (6 - i));
    const count = active
      .filter((r) => isSameDay(new Date(r.createdAt), day))
      .reduce((sum, r) => sum + r.items.reduce((s, item) => s + item.quantity, 0), 0);
    return { label: WEEKDAY_LABELS[day.getDay()], count };
  });

  const salesByBag = new Map<string, number>();
  for (const r of active) {
    for (const item of r.items) {
      salesByBag.set(item.name, (salesByBag.get(item.name) ?? 0) + item.quantity);
    }
  }
  const bestSellers = Array.from(salesByBag.entries())
    .map(([name, sales]) => ({ name, sales }))
    .sort((a, b) => b.sales - a.sales)
    .slice(0, 3);

  const hasData = active.length > 0;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold text-ink">Analytics</h1>
        <p className="mt-1 text-sm text-muted">Track your store&apos;s rescue impact over time</p>
      </div>

      {!isLoading && !hasData ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-surface py-16 text-center">
          <BarChart3 size={32} className="text-muted" />
          <p className="font-medium text-ink">No data yet</p>
          <p className="text-sm text-muted">Your stats will show up here once customers start reserving your bags.</p>
        </div>
      ) : (
        <>
          <div className="rounded-2xl border border-border bg-surface p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-semibold text-ink">Monthly sales</h2>
              <button
                onClick={() => backfillMutation.mutate()}
                disabled={backfillMutation.isPending}
                className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:bg-brand/5 hover:text-brand disabled:opacity-50"
              >
                <RefreshCw size={12} className={backfillMutation.isPending ? 'animate-spin' : ''} />
                Sync order history
              </button>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={(monthlySales ?? []).map((m) => ({ label: MONTH_LABELS[m.monthIndex], revenue: m.totalRevenue }))}>
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: '#7A7B80', fontSize: 12 }} />
                  <YAxis tickLine={false} axisLine={false} tick={{ fill: '#7A7B80', fontSize: 12 }} allowDecimals={false} />
                  <Tooltip cursor={{ fill: '#FDECE8' }} formatter={(value) => [`${Number(value).toFixed(2)} JOD`, 'Revenue']} />
                  <Bar dataKey="revenue" fill="#D6472C" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            {!monthlyLoading && monthlySales && (
              <div className="mt-4 flex flex-col">
                {[...monthlySales].reverse().map((m, index) => (
                  <div
                    key={m.month}
                    className={`flex items-center gap-3 py-2.5 text-sm ${index > 0 ? 'border-t border-border' : ''}`}
                  >
                    <span className="w-10 font-medium text-ink">{MONTH_LABELS[m.monthIndex]}</span>
                    <span className="flex-1 text-muted">{m.orderCount} orders</span>
                    <span className="font-medium text-ink">{m.totalRevenue.toFixed(2)} JOD</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-border bg-surface p-6">
            <h2 className="mb-4 font-semibold text-ink">Orders this week</h2>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barData}>
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: '#7A7B80', fontSize: 12 }} />
                  <YAxis tickLine={false} axisLine={false} tick={{ fill: '#7A7B80', fontSize: 12 }} allowDecimals={false} />
                  <Tooltip cursor={{ fill: '#FDECE8' }} />
                  <Bar dataKey="count" fill="#D6472C" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-surface p-6">
            <h2 className="mb-4 font-semibold text-ink">Best sellers</h2>
            <div className="flex flex-col">
              {bestSellers.map((item, index) => (
                <div
                  key={item.name}
                  className={`flex items-center gap-3 py-3 ${index > 0 ? 'border-t border-border' : ''}`}
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-dark text-xs font-semibold text-white">
                    {index + 1}
                  </span>
                  <span className="flex-1 font-medium text-ink">{item.name}</span>
                  <span className="text-sm text-muted">{item.sales} orders</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
