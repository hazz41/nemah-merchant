'use client';

import { useEffect, useRef, useState } from 'react';

interface TimeSelectProps {
  /** Value in 24h "HH:mm", matching what the form/backend store. */
  value: string;
  onChange: (value: string) => void;
}

type Period = 'AM' | 'PM';

function parseTime24(time24: string): { hour12: number; minute: number; period: Period } {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time24);
  if (!match) return { hour12: 6, minute: 0, period: 'PM' };
  const h24 = parseInt(match[1], 10);
  const minute = parseInt(match[2], 10);
  const period: Period = h24 >= 12 ? 'PM' : 'AM';
  const hour12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return { hour12, minute, period };
}

function toTime24(hour12: number, minute: number, period: Period): string {
  let h24 = hour12 % 12;
  if (period === 'PM') h24 += 12;
  return `${String(h24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/**
 * Hour / minute number entry plus an AM-PM toggle, matching the toggle-button
 * pattern used for bag type / restaurant category elsewhere in this app. The
 * underlying value stays 24h "HH:mm" (what BagForm's schema/backend expect) —
 * only the entry UI is 12h.
 */
export function TimeSelect({ value, onChange }: TimeSelectProps) {
  const parsed = parseTime24(value || '18:00');
  const lastEmitted = useRef(value);

  const [hourText, setHourText] = useState(String(parsed.hour12));
  const [minuteText, setMinuteText] = useState(String(parsed.minute).padStart(2, '0'));
  const [period, setPeriod] = useState<Period>(parsed.period);

  // Re-sync local text only when the value changed from outside this component
  // (e.g. switching between add/edit defaults), not from our own onChange calls.
  useEffect(() => {
    if (value === lastEmitted.current) return;
    const next = parseTime24(value || '18:00');
    setHourText(String(next.hour12));
    setMinuteText(String(next.minute).padStart(2, '0'));
    setPeriod(next.period);
    lastEmitted.current = value;
  }, [value]);

  function emit(hour12: number, minute: number, nextPeriod: Period) {
    const next = toTime24(hour12, minute, nextPeriod);
    lastEmitted.current = next;
    onChange(next);
  }

  function handleHourChange(raw: string) {
    const digits = raw.replace(/\D/g, '').slice(0, 2);
    setHourText(digits);
    if (digits === '') return;
    emit(Math.min(12, Math.max(1, parseInt(digits, 10))), parseInt(minuteText || '0', 10), period);
  }

  function handleHourBlur() {
    const clamped = hourText === '' ? parsed.hour12 : Math.min(12, Math.max(1, parseInt(hourText, 10)));
    setHourText(String(clamped));
    emit(clamped, parseInt(minuteText || '0', 10), period);
  }

  function handleMinuteChange(raw: string) {
    const digits = raw.replace(/\D/g, '').slice(0, 2);
    setMinuteText(digits);
    if (digits === '') return;
    emit(parseInt(hourText || '1', 10), Math.min(59, Math.max(0, parseInt(digits, 10))), period);
  }

  function handleMinuteBlur() {
    const clamped = minuteText === '' ? parsed.minute : Math.min(59, Math.max(0, parseInt(minuteText, 10)));
    setMinuteText(String(clamped).padStart(2, '0'));
    emit(parseInt(hourText || '1', 10), clamped, period);
  }

  function handlePeriodChange(next: Period) {
    setPeriod(next);
    emit(parseInt(hourText, 10) || parsed.hour12, parseInt(minuteText, 10) || 0, next);
  }

  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center gap-1 rounded-lg border border-border bg-surface px-3 py-2 focus-within:border-brand">
        <input
          type="text"
          inputMode="numeric"
          value={hourText}
          onChange={(e) => handleHourChange(e.target.value)}
          onBlur={handleHourBlur}
          placeholder="6"
          aria-label="Hour"
          className="w-5 bg-transparent text-center text-sm text-ink outline-none"
        />
        <span className="text-sm text-muted">:</span>
        <input
          type="text"
          inputMode="numeric"
          value={minuteText}
          onChange={(e) => handleMinuteChange(e.target.value)}
          onBlur={handleMinuteBlur}
          placeholder="00"
          aria-label="Minute"
          className="w-5 bg-transparent text-center text-sm text-ink outline-none"
        />
      </div>

      <div className="flex overflow-hidden rounded-lg border border-border">
        {(['AM', 'PM'] as const).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => handlePeriodChange(p)}
            className={`px-3 py-2 text-sm font-medium transition-colors ${
              period === p ? 'bg-brand-light text-brand' : 'bg-surface text-muted'
            }`}
          >
            {p}
          </button>
        ))}
      </div>
    </div>
  );
}
