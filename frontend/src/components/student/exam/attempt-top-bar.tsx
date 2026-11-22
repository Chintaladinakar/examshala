'use client';

import * as React from 'react';
import { Check, CloudOff, RotateCw } from 'lucide-react';
import { Meter, type MeterTone } from '@/components/app/meter';
import { Spinner } from '@/components/ui/spinner';
import { formatClock } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { SaveState } from './use-attempt-autosave';

/** Honest, calm wording for every state the save queue can be in. */
export function SaveIndicator({ state, now }: { state: SaveState; now: number }) {
  let icon: React.ReactNode = <Check className="size-3.5" />;
  let label = 'Answers save as you go';
  let tone = 'text-muted-foreground';

  if (state.status === 'saving') {
    icon = <Spinner className="size-3.5" />;
    label = 'Saving';
  } else if (state.status === 'saved' && state.savedAt) {
    const seconds = Math.max(0, Math.round((now - state.savedAt) / 1000));
    label = seconds < 2 ? 'Saved just now' : `Saved ${seconds}s ago`;
  } else if (state.status === 'retrying') {
    icon = <RotateCw className="size-3.5" />;
    label = 'Not saved: retrying';
    tone = 'text-warning';
  } else if (state.status === 'offline') {
    icon = <CloudOff className="size-3.5" />;
    label = 'Offline: answers kept on this device';
    tone = 'text-warning';
  }

  return (
    <span className={cn('flex items-center gap-1.5 text-xs', tone)} role="status" aria-live="polite">
      {icon}
      <span className="truncate">{label}</span>
    </span>
  );
}

export function AttemptTopBar({
  title,
  subtitle,
  secondsLeft,
  totalSeconds,
  saveState,
  now,
  actions,
}: {
  title: string;
  subtitle?: string | null;
  secondsLeft: number;
  totalSeconds: number;
  saveState: SaveState;
  now: number;
  actions?: React.ReactNode;
}) {
  const tone: MeterTone = secondsLeft <= 60 ? 'danger' : secondsLeft <= 300 ? 'warning' : 'default';
  const clockTone =
    secondsLeft <= 60 ? 'text-destructive' : secondsLeft <= 300 ? 'text-warning' : 'text-foreground';

  return (
    <div className="sticky top-14 z-20 -mx-4 bg-background/95 backdrop-blur md:-mx-6 lg:-mx-8">
      <div className="flex items-center gap-3 px-4 py-2.5 md:px-6 lg:px-8">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{title}</p>
          {subtitle && <p className="truncate text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        <div className="hidden min-w-0 sm:block">
          <SaveIndicator state={saveState} now={now} />
        </div>
        <div className="shrink-0 text-right">
          <span className={cn('font-mono text-base font-medium tabular', clockTone)} aria-label="Time remaining">
            {formatClock(secondsLeft)}
          </span>
        </div>
        {actions}
      </div>
      <div className="px-4 pb-2 sm:hidden">
        <SaveIndicator state={saveState} now={now} />
      </div>
      <Meter
        value={secondsLeft}
        max={totalSeconds || 1}
        tone={tone}
        size="xs"
        className="rounded-none"
        label="Time remaining"
      />
    </div>
  );
}
