'use client';

import * as React from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { formatDate } from '@/lib/format';

export function startOfDay(value: Date): Date {
  const d = new Date(value);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Local calendar date as `YYYY-MM-DD`; never shifts across the timezone boundary. */
export function toISODate(value: Date): string {
  const y = value.getFullYear();
  const m = String(value.getMonth() + 1).padStart(2, '0');
  const d = String(value.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(value: Date, days: number): Date {
  const d = startOfDay(value);
  d.setDate(d.getDate() + days);
  return d;
}

function sameDay(a: Date, b: Date) {
  return toISODate(a) === toISODate(b);
}

/** Day label: "Today", "Yesterday", or the formatted date. */
export function dayLabel(value: Date): string {
  const today = startOfDay(new Date());
  if (sameDay(value, today)) return 'Today';
  if (sameDay(value, addDays(today, -1))) return 'Yesterday';
  return formatDate(value, { weekday: 'short', day: 'numeric', month: 'short' });
}

/**
 * Date control for the attendance roster: a step back / forward pair around a
 * popover calendar. Future days are out of range.
 */
export function DayField({
  value,
  onChange,
  disabled,
}: {
  value: Date;
  onChange: (next: Date) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const today = startOfDay(new Date());
  const atToday = sameDay(value, today);

  return (
    <div className="flex items-center gap-1">
      <Button
        variant="outline"
        size="icon"
        aria-label="Previous day"
        disabled={disabled}
        onClick={() => onChange(addDays(value, -1))}
      >
        <ChevronLeft />
      </Button>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant="outline" disabled={disabled} className="w-40 justify-start font-normal">
            <CalendarDays />
            {dayLabel(value)}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto p-0">
          <Calendar
            mode="single"
            autoFocus
            selected={value}
            defaultMonth={value}
            disabled={{ after: today }}
            onSelect={(next) => {
              if (!next) return;
              onChange(startOfDay(next));
              setOpen(false);
            }}
          />
        </PopoverContent>
      </Popover>
      <Button
        variant="outline"
        size="icon"
        aria-label="Next day"
        disabled={disabled || atToday}
        onClick={() => onChange(addDays(value, 1))}
      >
        <ChevronRight />
      </Button>
    </div>
  );
}
