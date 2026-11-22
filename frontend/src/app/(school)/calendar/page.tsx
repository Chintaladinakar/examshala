'use client';

import * as React from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  FileText,
  Megaphone,
  Plus,
  RotateCw,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { PageHeader } from '@/components/app/page-header';
import { Panel } from '@/components/app/panel';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/app/states';
import { useMounted } from '@/lib/use-mounted';
import { EVENT_TYPE_LABEL, EventDialog } from '@/components/school/calendar/event-dialog';
import {
  MonthGrid,
  dayKey,
  fromDayKey,
  monthLabel,
  shiftMonth,
  type MonthCursor,
  type SchoolEvent,
} from '@/components/school/calendar/month-grid';
import { useSchool } from '@/components/shell/school-shell';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { getUserFriendlyErrorMessage } from '@/lib/error-handler';
import { formatDate, formatTime, pluralize } from '@/lib/format';

const TYPE_ICON: Record<SchoolEvent['type'], LucideIcon> = {
  assignment_due: ClipboardList,
  exam: FileText,
  announcement: Megaphone,
  custom: CalendarDays,
};

function typeLabel(event: SchoolEvent): string {
  if (event.type === 'assignment_due') return 'Assignment due';
  if (event.type === 'exam') return 'Exam';
  if (event.type === 'announcement') return 'Announcement';
  return EVENT_TYPE_LABEL[event.eventType ?? 'other'] ?? 'Event';
}

/** Exams and assignment deadlines carry a time; whole-day events do not. */
function showsTime(event: SchoolEvent): boolean {
  return event.type === 'exam' || event.type === 'assignment_due';
}

export default function CalendarPage() {
  const { isPrincipal } = useSchool();

  // Which month to open on, and which day is selected, both come from the local clock.
  // The server has its own, in its own timezone, so it would render a month and a
  // highlighted day that can simply be wrong for the viewer — and would disagree with the
  // client on hydration. The events themselves are fetched in an effect, so this page's
  // server-rendered HTML was already its skeleton; it now stays that way until mounted.
  const mounted = useMounted();

  const [cursor, setCursor] = React.useState<MonthCursor>(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  });
  const [selected, setSelected] = React.useState<string>(() => dayKey(new Date()));
  const [events, setEvents] = React.useState<SchoolEvent[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);
  const [addOpen, setAddOpen] = React.useState(false);
  const [toDelete, setToDelete] = React.useState<SchoolEvent | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<SchoolEvent[]>(`/api/calendar?year=${cursor.year}&month=${cursor.month}`);
      setEvents(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err);
      setEvents([]);
    } finally {
      setLoading(false);
    }
  }, [cursor]);

  React.useEffect(() => {
    void load();
  }, [load]);

  function goToMonth(next: MonthCursor) {
    setCursor(next);
    const now = new Date();
    const isCurrent = next.year === now.getFullYear() && next.month === now.getMonth() + 1;
    setSelected(isCurrent ? dayKey(now) : dayKey(new Date(next.year, next.month - 1, 1)));
  }

  const eventsByDay = React.useMemo(() => {
    const map = new Map<string, SchoolEvent[]>();
    for (const event of events) {
      const date = new Date(event.date);
      if (Number.isNaN(date.getTime())) continue;
      const key = dayKey(date);
      const list = map.get(key);
      if (list) list.push(event);
      else map.set(key, [event]);
    }
    return map;
  }, [events]);

  const selectedEvents = eventsByDay.get(selected) ?? [];
  const selectedDate = fromDayKey(selected);

  async function deleteEvent(event: SchoolEvent) {
    try {
      await api.delete(`/api/calendar/${encodeURIComponent(event.id)}`);
      setEvents((prev) => prev.filter((e) => e.id !== event.id));
      toast.success('Event deleted');
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: 'delete' }));
      throw err;
    }
  }

  if (!mounted) {
    return (
      <>
        <PageHeader
          title="Calendar"
          description="Exams, assignment deadlines, announcements and school events, month by month."
        />
        <ListSkeleton rows={6} />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Calendar"
        description={
          loading
            ? 'Exams, assignment deadlines, announcements and school events, month by month.'
            : `${pluralize(events.length, 'event')} in ${monthLabel(cursor)}.`
        }
        actions={
          <>
            <Button variant="ghost" size="icon" aria-label="Refresh" onClick={() => void load()} disabled={loading}>
              <RotateCw className={loading ? 'animate-spin' : undefined} />
            </Button>
            {isPrincipal && (
              <Button onClick={() => setAddOpen(true)}>
                <Plus />
                Add event
              </Button>
            )}
          </>
        }
      />

      {error && !loading ? (
        <Panel>
          <ErrorState error={error} onRetry={() => void load()} />
        </Panel>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <Panel
            className="lg:col-span-2"
            flush
            title={monthLabel(cursor)}
            action={
              <>
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label="Previous month"
                  onClick={() => goToMonth(shiftMonth(cursor, -1))}
                >
                  <ChevronLeft />
                </Button>
                <Button variant="outline" size="sm" onClick={() => goToMonth({ year: new Date().getFullYear(), month: new Date().getMonth() + 1 })}>
                  Today
                </Button>
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label="Next month"
                  onClick={() => goToMonth(shiftMonth(cursor, 1))}
                >
                  <ChevronRight />
                </Button>
              </>
            }
          >
            <MonthGrid
              cursor={cursor}
              eventsByDay={eventsByDay}
              selected={selected}
              onSelect={setSelected}
              loading={loading}
            />
          </Panel>

          <Panel
            flush
            className="self-start"
            title={formatDate(selectedDate, { weekday: 'long', day: 'numeric', month: 'long' })}
            description={
              loading
                ? 'Loading'
                : selectedEvents.length > 0
                  ? pluralize(selectedEvents.length, 'event')
                  : 'Nothing scheduled'
            }
          >
            {loading ? (
              <ListSkeleton rows={3} />
            ) : selectedEvents.length === 0 ? (
              <EmptyState
                icon={CalendarDays}
                title="No events on this day"
                description={
                  isPrincipal
                    ? 'Holidays, meetings and school events you add show up here.'
                    : 'Exams, assignment deadlines and school events for this day show up here.'
                }
                action={
                  isPrincipal ? (
                    <Button variant="outline" onClick={() => setAddOpen(true)}>
                      <Plus />
                      Add event
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <ul className="divide-y">
                {selectedEvents.map((event) => {
                  const Icon = TYPE_ICON[event.type] ?? CalendarDays;
                  const meta = [
                    typeLabel(event),
                    event.className,
                    showsTime(event) ? formatTime(event.date) : null,
                  ].filter(Boolean);
                  return (
                    <li key={event.id} className="flex items-start gap-3 px-4 py-3 md:px-5">
                      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md border">
                        <Icon className="size-3.5 text-muted-foreground" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium break-words">{event.title}</p>
                        <p className="text-xs text-muted-foreground">{meta.join(' · ')}</p>
                        {event.description && (
                          <p className="mt-1 text-xs break-words text-muted-foreground">{event.description}</p>
                        )}
                      </div>
                      {isPrincipal && event.type === 'custom' && (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Delete ${event.title}`}
                          onClick={() => setToDelete(event)}
                        >
                          <Trash2 />
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        </div>
      )}

      <EventDialog open={addOpen} onOpenChange={setAddOpen} defaultDate={selected} onCreated={() => void load()} />

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={`Delete ${toDelete?.title}?`}
        description="It disappears from everyone's calendar in this workspace. This cannot be undone."
        confirmLabel="Delete event"
        destructive
        onConfirm={async () => {
          if (toDelete) await deleteEvent(toDelete);
        }}
      />
    </>
  );
}
