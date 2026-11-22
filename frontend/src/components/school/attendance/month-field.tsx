'use client';

import * as React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';

export type MonthCursor = { year: number; month: number };

export function monthLabel({ year, month }: MonthCursor): string {
  return new Date(year, month - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

export function shiftMonth({ year, month }: MonthCursor, delta: number): MonthCursor {
  const d = new Date(year, month - 1 + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}

export function currentMonth(): MonthCursor {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

/** Step back and forward through months, with the month named between. */
export function MonthField({
  value,
  onChange,
  disabled,
  maxFuture = true,
}: {
  value: MonthCursor;
  onChange: (next: MonthCursor) => void;
  disabled?: boolean;
  /** Stop at the current month. */
  maxFuture?: boolean;
}) {
  const now = currentMonth();
  const atLatest = maxFuture && value.year === now.year && value.month === now.month;
  return (
    <div className="flex items-center gap-1">
      <Button
        variant="outline"
        size="icon"
        aria-label="Previous month"
        disabled={disabled}
        onClick={() => onChange(shiftMonth(value, -1))}
      >
        <ChevronLeft />
      </Button>
      <span className="w-36 text-center text-sm font-medium tabular">{monthLabel(value)}</span>
      <Button
        variant="outline"
        size="icon"
        aria-label="Next month"
        disabled={disabled || atLatest}
        onClick={() => onChange(shiftMonth(value, 1))}
      >
        <ChevronRight />
      </Button>
    </div>
  );
}
