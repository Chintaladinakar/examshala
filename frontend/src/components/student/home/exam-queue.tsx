'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, CalendarClock, RotateCw } from 'lucide-react';
import { Panel } from '@/components/app/panel';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { Button } from '@/components/ui/button';
import { useResource } from '@/hooks/use-resource';
import { formatDateTime, formatDuration, formatRelative, pluralize } from '@/lib/format';

/** Shape returned by `GET /api/exams/student/available` (backend `listAvailableExams`). */
type AvailableExam = {
  id: string;
  title: string;
  subject: string | null;
  examType: string;
  durationMinutes: number;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  Class: { id: string; name: string } | null;
  _count: { examQuestions: number };
  attempts: { id: string; status: string; percentage: number | null }[];
};

type Phase = 'open' | 'upcoming' | 'closed';

type QueueItem = {
  exam: AvailableExam;
  phase: Phase;
  resuming: boolean;
  /** When it opens, or when it closes if it is already open. */
  deadline: string | null;
};

function toQueue(exams: AvailableExam[], now: number): QueueItem[] {
  const items: QueueItem[] = [];

  for (const exam of exams) {
    const attempt = exam.attempts?.[0];
    // A finished attempt belongs on the results screen, not in the queue.
    if (attempt && attempt.status !== 'in_progress') continue;

    const start = exam.scheduledStart ? new Date(exam.scheduledStart).getTime() : null;
    const end = exam.scheduledEnd ? new Date(exam.scheduledEnd).getTime() : null;

    let phase: Phase = 'open';
    if (start !== null && now < start) phase = 'upcoming';
    else if (end !== null && now > end) phase = 'closed';

    items.push({
      exam,
      phase,
      resuming: attempt?.status === 'in_progress',
      deadline: phase === 'upcoming' ? exam.scheduledStart : phase === 'open' ? exam.scheduledEnd : exam.scheduledEnd,
    });
  }

  const order: Record<Phase, number> = { open: 0, upcoming: 1, closed: 2 };
  return items.sort((a, b) => {
    if (order[a.phase] !== order[b.phase]) return order[a.phase] - order[b.phase];
    const at = a.deadline ? new Date(a.deadline).getTime() : Number.MAX_SAFE_INTEGER;
    const bt = b.deadline ? new Date(b.deadline).getTime() : Number.MAX_SAFE_INTEGER;
    return at - bt;
  });
}

function timingLabel(item: QueueItem): string {
  const { exam, phase, deadline } = item;
  const meta = [
    exam.subject || exam.Class?.name,
    formatDuration(exam.durationMinutes),
    pluralize(exam._count?.examQuestions ?? 0, 'question'),
  ].filter(Boolean);

  if (phase === 'upcoming' && deadline) return `${meta.join(' · ')} · opens ${formatRelative(deadline)}`;
  if (phase === 'open' && deadline) return `${meta.join(' · ')} · closes ${formatRelative(deadline)}`;
  if (phase === 'closed' && deadline) return `${meta.join(' · ')} · closed ${formatDateTime(deadline)}`;
  return meta.join(' · ');
}

/**
 * What the student has to do next: exams open now, exams scheduled, and
 * anything whose window has closed without an attempt.
 */
export function ExamQueue() {
  const { data, error, loading, reload } = useResource<AvailableExam[]>('/api/exams/student/available');
  const [now, setNow] = React.useState(() => Date.now());

  // Re-evaluates "opens in…" / "closes in…" without a reload.
  React.useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const items = React.useMemo(() => toQueue(Array.isArray(data) ? data : [], now), [data, now]);
  const shown = items.slice(0, 5);
  const openCount = items.filter((i) => i.phase === 'open').length;

  return (
    <Panel
      title="Next up"
      description={
        !loading && openCount > 0 ? `${pluralize(openCount, 'exam')} open now.` : 'Exams you can sit and exams on the way.'
      }
      action={
        <Button variant="ghost" size="sm" asChild>
          <Link href="/studentdashboard/exams">
            All exams
            <ArrowRight />
          </Link>
        </Button>
      }
      flush
    >
      {loading ? (
        <ListSkeleton rows={3} />
      ) : error ? (
        <div className="p-4 md:p-5">
          <ErrorState error={error} compact onRetry={() => void reload()} />
        </div>
      ) : shown.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title="Nothing to sit right now"
          description="Exams your teachers publish for your class show up here, with the time they open."
          action={
            <Button variant="outline" asChild>
              <Link href="/studentdashboard/timetable">View timetable</Link>
            </Button>
          }
        />
      ) : (
        <ul className="divide-y">
          {shown.map((item) => (
            <li key={item.exam.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 md:px-5">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-medium">{item.exam.title}</p>
                  <StatusBadge tone={item.phase === 'open' ? 'info' : 'neutral'}>
                    {item.phase === 'open' ? 'Open now' : item.phase === 'upcoming' ? 'Scheduled' : 'Closed'}
                  </StatusBadge>
                </div>
                <p className="mt-1 truncate text-xs text-muted-foreground" suppressHydrationWarning>{timingLabel(item)}</p>
              </div>
              {item.phase === 'open' ? (
                <Button size="sm" asChild>
                  <Link href={`/studentdashboard/exams/live/${item.exam.id}`}>
                    {item.resuming ? 'Resume exam' : 'Start exam'}
                  </Link>
                </Button>
              ) : item.phase === 'closed' ? (
                <span className="text-xs text-muted-foreground">Window closed</span>
              ) : null}
            </li>
          ))}
          {items.length > shown.length && (
            <li className="px-4 py-3 md:px-5">
              <Button variant="ghost" size="sm" asChild className="-ml-2">
                <Link href="/studentdashboard/exams">{`Show ${items.length - shown.length} more`}</Link>
              </Button>
            </li>
          )}
        </ul>
      )}
      {!loading && !error && shown.length > 0 && (
        <div className="flex justify-end border-t px-4 py-2 md:px-5">
          <Button variant="ghost" size="sm" onClick={() => void reload()} aria-label="Refresh exams">
            <RotateCw />
            Refresh
          </Button>
        </div>
      )}
    </Panel>
  );
}
