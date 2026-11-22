import * as React from 'react';
import { cn } from '@/lib/utils';

export type MeterTone = 'default' | 'success' | 'warning' | 'danger' | 'info';

const fill: Record<MeterTone, string> = {
  default: 'bg-foreground',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-destructive',
  info: 'bg-info',
};

/**
 * The signature element: a thin rule that fills to show a share of something
 * (time left in an attempt, attendance, a score, completion). Monochrome by
 * default; give it a tone only when the value carries a status.
 *
 * `toneByValue` picks a status tone from thresholds (for attendance or scores).
 */
export function Meter({
  value,
  max = 100,
  tone,
  toneByValue,
  size = 'sm',
  className,
  label,
}: {
  value: number | null | undefined;
  max?: number;
  tone?: MeterTone;
  /** e.g. `{ danger: 50, warning: 75 }`: below 50 danger, below 75 warning, otherwise default. */
  toneByValue?: { danger?: number; warning?: number };
  size?: 'xs' | 'sm' | 'md';
  className?: string;
  /** Accessible label; required when the meter stands alone without visible text. */
  label?: string;
}) {
  const safeMax = max > 0 ? max : 100;
  const pct = Math.max(0, Math.min(100, ((value ?? 0) / safeMax) * 100));
  let t: MeterTone = tone ?? 'default';
  if (!tone && toneByValue) {
    if (toneByValue.danger !== undefined && pct < toneByValue.danger) t = 'danger';
    else if (toneByValue.warning !== undefined && pct < toneByValue.warning) t = 'warning';
  }
  const h = size === 'xs' ? 'h-px' : size === 'sm' ? 'h-1' : 'h-1.5';
  return (
    <div
      role="meter"
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-valuenow={value ?? 0}
      aria-label={label}
      className={cn('w-full overflow-hidden rounded-full bg-border', h, className)}
    >
      <div
        className={cn('h-full rounded-full transition-[width] duration-500 ease-[var(--ease-out-expo)]', fill[t])}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
