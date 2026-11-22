'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CalendarDays, ChevronLeft, ChevronRight, ClipboardList, FileText, Megaphone } from 'lucide-react';
import { Panel } from '@/components/app/panel';
import { EmptyState } from '@/components/app/states';
import { StatusBadge, type Tone } from '@/components/app/status-badge';
import { Button } from '@/components/ui/button';
import { formatDate, formatTime } from '@/lib/format';
import { useMounted } from '@/lib/use-mounted';
import { cn } from '@/lib/utils';
import type { StudentCalendarEvent } from '@/lib/student/data';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const TYPE: Record<StudentCalendarEvent['type'], { label: string; tone: Tone; icon: typeof CalendarDays }> = {
  exam: { label: 'Exam', tone: 'info', icon: ClipboardList },
  assignment_due: { label: 'Assignment due', tone: 'warning', icon: FileText },
  announcement: { label: 'Announcement', tone: 'neutral', icon: Megaphone },
};

function localKey(value: string): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function hrefFor(event: StudentCalendarEvent): string | null {
  if (event.type === 'exam') return `/studentdashboard/exams/${event.id.replace(/^exam-/, '')}`;
  if (event.type === 'announcement') return '/studentdashboard/announcements';
  return null;
}

export function CalendarInteractive({
  events,
  year,
  month,
}: {
  events: StudentCalendarEvent[];
  /** Calendar month, 1-12. */
  year: number;
  month: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();
  const [selectedDay, setSelectedDay] = React.useState<string | null>(null);

  const byDay = React.useMemo(() => {
    const map = new Map<string, StudentCalendarEvent[]>();
    for (const e of events) {
      const key = localKey(e.date);
      if (!key) continue;
      const list = map.get(key);
      if (list) list.push(e);
      else map.set(key, [e]);
    }
    return map;
  }, [events]);

  const monthLabel = new Date(year, month - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  const daysInMonth = new Date(year, month, 0).getDate();
  const firstWeekday = (new Date(year, month - 1, 1).getDay() + 6) % 7;
  // Which day is "today" depends on the viewer's clock and timezone, so it is resolved
  // after mount. Rendered on the server it would highlight the server's today, which is
  // the wrong day for anyone in another timezone — and disagrees with the client anyway.
  const mounted = useMounted();
  const todayKey = mounted ? localKey(new Date().toISOString()) : null;

  const cells: Array<number | null> = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  function go(delta: number) {
    const next = new Date(year, month - 1 + delta, 1);
    setSelectedDay(null);
    startTransition(() => {
      router.push(`/studentdashboard/calendar?year=${next.getFullYear()}&month=${next.getMonth() + 1}`);
    });
  }

  const agenda = selectedDay ? (byDay.get(selectedDay) ?? []) : events;

  return (
    <div className="space-y-6">
      <Panel
        title={monthLabel}
        flush
        action={
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon-sm" aria-label="Previous month" disabled={pending} onClick={() => go(-1)}>
              <ChevronLeft />
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label="Next month" disabled={pending} onClick={() => go(1)}>
              <ChevronRight />
            </Button>
          </div>
        }
      >
        <div className={cn('p-3 md:p-4', pending && 'opacity-60')}>
          <div className="grid grid-cols-7 gap-1">
            {WEEKDAYS.map((d) => (
              <div key={d} className="pb-1 text-center text-xs text-muted-foreground">
                <span className="sm:hidden">{d.slice(0, 1)}</span>
                <span className="hidden sm:inline">{d}</span>
              </div>
            ))}
            {cells.map((day, i) => {
              if (day === null) return <div key={`pad-${i}`} />;
              const key = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
              const dayEvents = byDay.get(key) ?? [];
              const isToday = key === todayKey;
              const isSelected = key === selectedDay;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={isSelected}
                  disabled={dayEvents.length === 0}
                  onClick={() => setSelectedDay(isSelected ? null : key)}
                  className={cn(
                    'flex min-h-14 flex-col gap-1 rounded-md p-1.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring md:min-h-24',
                    dayEvents.length > 0 && 'bg-muted/50 hover:bg-accent/60',
                    isSelected && 'bg-accent'
                  )}
                >
                  <span
                    className={cn(
                      'text-xs tabular',
                      isToday ? 'font-medium text-foreground' : 'text-muted-foreground',
                      dayEvents.length === 0 && !isToday && 'text-muted-foreground/60'
                    )}
                  >
                    {day}
                    {isToday && <span className="ml-1 hidden text-[11px] sm:inline">today</span>}
                  </span>
                  <span className="flex flex-wrap gap-0.5 md:hidden">
                    {dayEvents.slice(0, 3).map((e) => (
                      <span
                        key={e.id}
                        aria-hidden
                        className={cn(
                          'size-1.5 rounded-full',
                          e.type === 'exam' ? 'bg-info' : e.type === 'assignment_due' ? 'bg-warning' : 'bg-muted-foreground'
                        )}
                      />
                    ))}
                  </span>
                  <span className="hidden min-w-0 flex-col gap-0.5 md:flex">
                    {dayEvents.slice(0, 2).map((e) => (
                      <span key={e.id} className="truncate text-[11px] leading-4 text-foreground" title={e.title}>
                        {e.title}
                      </span>
                    ))}
                    {dayEvents.length > 2 && (
                      <span className="text-[11px] text-muted-foreground">+{dayEvents.length - 2} more</span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </Panel>

      <Panel
        title={selectedDay ? formatDate(`${selectedDay}T00:00:00`) : `Everything in ${monthLabel}`}
        description={selectedDay ? 'One day of the month' : undefined}
        action={
          selectedDay ? (
            <Button variant="ghost" size="sm" onClick={() => setSelectedDay(null)}>
              Show whole month
            </Button>
          ) : undefined
        }
        flush
      >
        {agenda.length === 0 ? (
          <EmptyState
            icon={CalendarDays}
            title={selectedDay ? 'Nothing on this day' : `Nothing scheduled in ${monthLabel}`}
            description="Exams, assignment deadlines and announcements for your classes show up here."
          />
        ) : (
          <ul className="divide-y">
            {agenda.map((e) => {
              const meta = TYPE[e.type] ?? TYPE.announcement;
              const href = hrefFor(e);
              const Icon = meta.icon;
              const body = (
                <>
                  <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{e.title}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {formatDate(e.date)} · {formatTime(e.date)}
                      {e.className ? ` · ${e.className}` : ''}
                    </p>
                  </div>
                  <StatusBadge tone={meta.tone} dot={false} className="mt-0.5 shrink-0">
                    {meta.label}
                  </StatusBadge>
                </>
              );
              return (
                <li key={e.id}>
                  {href ? (
                    <Link
                      href={href}
                      className="flex gap-3 px-4 py-3 outline-none transition-colors hover:bg-accent/50 focus-visible:bg-accent/50 md:px-5"
                    >
                      {body}
                    </Link>
                  ) : (
                    <div className="flex gap-3 px-4 py-3 md:px-5">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}
