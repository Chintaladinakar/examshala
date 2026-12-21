'use client';

import * as React from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

export type SchoolEvent = {
  id: string;
  type: 'assignment_due' | 'exam' | 'announcement' | 'custom';
  title: string;
  date: string;
  classId?: string;
  className?: string;
  eventType?: string;
  description?: string | null;
};

export type MonthCursor = { year: number; month: number };

/** Local `YYYY-MM-DD` key; stays on the day the user sees in every timezone. */
export function dayKey(value: Date): string {
  const y = value.getFullYear();
  const m = String(value.getMonth() + 1).padStart(2, '0');
  const d = String(value.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Turns a `YYYY-MM-DD` key back into a local Date at midnight. */
export function fromDayKey(key: string): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1);
}

export function monthLabel({ year, month }: MonthCursor): string {
  return new Date(year, month - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

export function shiftMonth({ year, month }: MonthCursor, delta: number): MonthCursor {
  const d = new Date(year, month - 1 + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Monday-first index for a JS day number. */
function weekdayIndex(day: number): number {
  return (day + 6) % 7;
}

/**
 * Month view. Every day is a button; days carrying events show one dot per
 * event (up to three) so the shape of the month reads at a glance.
 */
export function MonthGrid({
  cursor,
  eventsByDay,
  selected,
  onSelect,
  loading,
}: {
  cursor: MonthCursor;
  eventsByDay: Map<string, SchoolEvent[]>;
  selected: string | null;
  onSelect: (key: string) => void;
  loading: boolean;
}) {
  const todayKey = dayKey(new Date());
  const daysInMonth = new Date(cursor.year, cursor.month, 0).getDate();
  const leading = weekdayIndex(new Date(cursor.year, cursor.month - 1, 1).getDay());
  const trailing = (7 - ((leading + daysInMonth) % 7)) % 7;

  return (
    <div>
      <div className="grid grid-cols-7 border-b">
        {WEEKDAYS.map((label) => (
          <div key={label} className="px-1 py-2 text-center text-xs text-muted-foreground">
            <span aria-hidden="true" className="sm:hidden">
              {label.charAt(0)}
            </span>
            <span className="hidden sm:inline">{label}</span>
            <span className="sr-only sm:hidden">{label}</span>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-px bg-border">
        {Array.from({ length: leading }).map((_, index) => (
          <div key={`lead-${index}`} className="aspect-square bg-card sm:aspect-[7/5]" />
        ))}
        {Array.from({ length: daysInMonth }).map((_, index) => {
          const day = index + 1;
          const key = dayKey(new Date(cursor.year, cursor.month - 1, day));
          const events = eventsByDay.get(key) ?? [];
          const isToday = key === todayKey;
          const isSelected = key === selected;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelect(key)}
              aria-pressed={isSelected}
              aria-label={`${day} ${monthLabel(cursor)}, ${events.length === 1 ? '1 event' : `${events.length} events`}`}
              className={cn(
                'relative flex aspect-square flex-col items-start gap-1 p-1.5 text-left outline-none transition-colors sm:aspect-[7/5] sm:p-2',
                isSelected ? 'bg-accent' : 'bg-card hover:bg-accent/50',
                'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset'
              )}
            >
              <span
                className={cn(
                  'flex size-5 items-center justify-center rounded text-xs tabular',
                  isToday ? 'bg-foreground font-medium text-background' : 'text-muted-foreground',
                  isSelected && !isToday && 'text-foreground'
                )}
              >
                {day}
              </span>
              {loading ? (
                index % 3 === 0 && <Skeleton className="h-1.5 w-8 rounded-full" />
              ) : events.length > 0 ? (
                <>
                  <span className="flex items-center gap-0.5" aria-hidden="true">
                    {events.slice(0, 3).map((event) => (
                      <span key={event.id} className="size-1.5 rounded-full bg-muted-foreground" />
                    ))}
                    {events.length > 3 && <span className="text-[10px] text-muted-foreground">+{events.length - 3}</span>}
                  </span>
                  <span className="hidden min-w-0 text-xs leading-tight text-muted-foreground lg:block">
                    <span className="line-clamp-2 break-words">{events[0].title}</span>
                  </span>
                </>
              ) : null}
            </button>
          );
        })}
        {Array.from({ length: trailing }).map((_, index) => (
          <div key={`trail-${index}`} className="aspect-square bg-card sm:aspect-[7/5]" />
        ))}
      </div>
    </div>
  );
}
