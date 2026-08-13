import { TrendingUp, TrendingDown, Minus } from 'lucide-react';

interface StatCardProps {
  label: string;
  value: string;
  trend: 'up' | 'down' | 'neutral';
  trendLabel: string;
}

const TREND_ICON = { up: TrendingUp, down: TrendingDown, neutral: Minus };
const TREND_COLOR = { up: 'text-success', down: 'text-error', neutral: 'text-muted' };

export function StatCard({ label, value, trend, trendLabel }: StatCardProps) {
  const TrendIcon = TREND_ICON[trend];

  return (
    <div className="flex-1 rounded-2xl border border-border bg-surface p-5">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1.5 text-2xl font-semibold text-ink">{value}</p>
      <div className={`mt-2 flex items-center gap-1 text-xs ${TREND_COLOR[trend]}`}>
        <TrendIcon size={14} strokeWidth={2} />
        <span>{trendLabel}</span>
      </div>
    </div>
  );
}
