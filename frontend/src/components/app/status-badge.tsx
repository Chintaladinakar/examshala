import * as React from 'react';
import { cn } from '@/lib/utils';

export type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'strong';

const toneClass: Record<Tone, string> = {
  neutral: 'text-muted-foreground border-border',
  strong: 'text-foreground border-foreground/30',
  success: 'text-success border-success/30',
  warning: 'text-warning border-warning/30',
  danger: 'text-destructive border-destructive/30',
  info: 'text-info border-info/30',
};

const dotClass: Record<Tone, string> = {
  neutral: 'bg-muted-foreground',
  strong: 'bg-foreground',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-destructive',
  info: 'bg-info',
};

/**
 * Maps the status strings stored in the database to a tone and a readable
 * label. Unknown values fall back to neutral with the raw value prettified.
 */
const STATUS_MAP: Record<string, { tone: Tone; label?: string }> = {
  active: { tone: 'success' },
  approved: { tone: 'success' },
  accepted: { tone: 'success' },
  published: { tone: 'success' },
  present: { tone: 'success' },
  passed: { tone: 'success' },
  pass: { tone: 'success', label: 'Passed' },
  completed: { tone: 'success' },
  evaluated: { tone: 'success', label: 'Graded' },
  graded: { tone: 'success' },
  reviewed: { tone: 'success' },
  submitted: { tone: 'info' },
  live: { tone: 'info' },
  ongoing: { tone: 'info' },
  in_progress: { tone: 'info', label: 'In progress' },
  scheduled: { tone: 'info' },
  upcoming: { tone: 'info' },
  pending: { tone: 'warning' },
  invited: { tone: 'warning' },
  late: { tone: 'warning' },
  auto_submitted: { tone: 'warning', label: 'Auto-submitted' },
  removal_requested: { tone: 'warning', label: 'Removal requested' },
  draft: { tone: 'neutral' },
  archived: { tone: 'neutral' },
  closed: { tone: 'neutral' },
  ended: { tone: 'neutral' },
  inactive: { tone: 'danger' },
  rejected: { tone: 'danger' },
  absent: { tone: 'danger' },
  failed: { tone: 'danger' },
  fail: { tone: 'danger', label: 'Failed' },
  suspended: { tone: 'danger' },
  expired: { tone: 'danger' },
  flagged: { tone: 'danger' },
};

function prettify(value: string): string {
  const s = value.replace(/[_-]+/g, ' ').trim().toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function StatusBadge({
  status,
  tone,
  children,
  className,
  dot = true,
}: {
  /** A raw status string; mapped to a tone and label automatically. */
  status?: string | null;
  tone?: Tone;
  children?: React.ReactNode;
  className?: string;
  dot?: boolean;
}) {
  const key = (status ?? '').toLowerCase();
  const mapped = STATUS_MAP[key];
  const t: Tone = tone ?? mapped?.tone ?? 'neutral';
  const label = children ?? mapped?.label ?? (status ? prettify(status) : '—');
  return (
    <span
      className={cn(
        'inline-flex h-5 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2 text-xs font-medium',
        toneClass[t],
        className
      )}
    >
      {dot && <span aria-hidden="true" className={cn('size-1.5 rounded-full', dotClass[t])} />}
      {label}
    </span>
  );
}
