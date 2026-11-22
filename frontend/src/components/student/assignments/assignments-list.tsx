'use client';

import * as React from 'react';
import Link from 'next/link';
import { CalendarClock, ClipboardList, RotateCw } from 'lucide-react';
import { Meter } from '@/components/app/meter';
import { Panel } from '@/components/app/panel';
import { StatStrip } from '@/components/app/stat-strip';
import { EmptyState, ErrorState } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { SearchInput, Toolbar } from '@/components/app/toolbar';
import { AssignmentsSkeleton } from '@/components/student/assignments/assignments-skeleton';
import {
  assignmentState,
  dueTime,
  isLate,
  rubricAwarded,
  rubricMax,
  type AssignmentState,
  type StudentAssignment,
} from '@/components/student/assignments/types';
import { formatCountdown } from '@/components/student/exam/types';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useResource } from '@/hooks/use-resource';
import { formatDate, formatNumber, formatScore } from '@/lib/format';

const ALL = '__all__';

const GROUPS: { state: AssignmentState; title: string; description: string }[] = [
  { state: 'open', title: 'To hand in', description: 'Due next first. You can change what you hand in until the due date.' },
  { state: 'overdue', title: 'Missed', description: 'The due date has passed, so these can no longer be handed in.' },
  { state: 'submitted', title: 'Handed in', description: 'Waiting for your teacher to mark them.' },
  { state: 'graded', title: 'Marked', description: 'Open one to read the feedback and the score for each criterion.' },
];

/** Re-renders on a slow beat so "due in" stays true without a ticking clock. */
function useNow(intervalMs = 60000) {
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function AssignmentsList() {
  const { data, error, loading, reload, refreshing } = useResource<StudentAssignment[]>('/api/student/assignments');
  const now = useNow();

  const [search, setSearch] = React.useState('');
  const [subject, setSubject] = React.useState(ALL);

  const assignments = React.useMemo(() => (Array.isArray(data) ? data : []), [data]);

  const subjects = React.useMemo(() => {
    const set = new Set(assignments.map((a) => a.subject).filter((s): s is string => Boolean(s)));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [assignments]);

  const totals = React.useMemo(() => {
    const counts: Record<AssignmentState, number> = { open: 0, overdue: 0, submitted: 0, graded: 0 };
    for (const a of assignments) counts[assignmentState(a, now)] += 1;
    return counts;
  }, [assignments, now]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return assignments.filter((a) => {
      if (subject !== ALL && a.subject !== subject) return false;
      if (q && !`${a.title} ${a.subject ?? ''} ${a.className ?? ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [assignments, search, subject]);

  const grouped = React.useMemo(() => {
    const map: Record<AssignmentState, StudentAssignment[]> = { open: [], overdue: [], submitted: [], graded: [] };
    for (const a of filtered) map[assignmentState(a, now)].push(a);
    map.open.sort((a, b) => dueTime(a) - dueTime(b));
    map.overdue.sort((a, b) => dueTime(b) - dueTime(a));
    map.submitted.sort((a, b) => dueTime(b) - dueTime(a));
    map.graded.sort((a, b) => dueTime(b) - dueTime(a));
    return map;
  }, [filtered, now]);

  if (loading) return <AssignmentsSkeleton />;

  if (error) {
    return (
      <Panel>
        <ErrorState error={error} title="Your assignments didn’t load" onRetry={() => void reload()} />
      </Panel>
    );
  }

  if (assignments.length === 0) {
    return (
      <EmptyState
        bordered
        icon={ClipboardList}
        title="No assignments yet"
        description="Work your teachers set for your class appears here, with the due date, the marks it carries and how it will be marked."
        action={
          <Button type="button" variant="outline" onClick={() => void reload()}>
            <RotateCw />
            Check again
          </Button>
        }
      />
    );
  }

  const filtersActive = search.trim() !== '' || subject !== ALL;

  return (
    <div className="space-y-6">
      <StatStrip
        stats={[
          { label: 'To hand in', value: formatNumber(totals.open), hint: totals.open === 0 ? 'Nothing waiting' : undefined },
          { label: 'Missed', value: formatNumber(totals.overdue) },
          { label: 'Handed in', value: formatNumber(totals.submitted), hint: 'Not marked yet' },
          { label: 'Marked', value: formatNumber(totals.graded) },
        ]}
      />

      <div>
        <Toolbar>
          <SearchInput value={search} onChange={setSearch} placeholder="Search by title, subject or class" />
          {subjects.length > 0 && (
            <Select value={subject} onValueChange={setSubject}>
              <SelectTrigger className="w-44" aria-label="Filter by subject">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All subjects</SelectItem>
                {subjects.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => void reload()}
            aria-label="Refresh assignments"
            className="ml-auto"
          >
            <RotateCw className={refreshing ? 'animate-spin' : undefined} />
          </Button>
        </Toolbar>

        {filtered.length === 0 ? (
          <EmptyState
            bordered
            icon={ClipboardList}
            title="No assignments match"
            description="Try another word, or clear the filters to see everything you have been set."
            action={
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setSearch('');
                  setSubject(ALL);
                }}
              >
                Clear filters
              </Button>
            }
          />
        ) : (
          <div className="space-y-6">
            {GROUPS.map((group) => {
              const list = grouped[group.state];
              if (list.length === 0) return null;
              return (
                <Panel key={group.state} title={group.title} description={group.description} flush>
                  <ul className="divide-y">
                    {list.map((assignment) => (
                      <li key={assignment.id}>
                        <AssignmentRow assignment={assignment} state={group.state} now={now} />
                      </li>
                    ))}
                  </ul>
                </Panel>
              );
            })}
          </div>
        )}

        {filtersActive && filtered.length > 0 && (
          <p className="mt-4 text-xs text-muted-foreground">
            Showing {formatNumber(filtered.length)} of {formatNumber(assignments.length)}.
          </p>
        )}
      </div>
    </div>
  );
}

function AssignmentRow({
  assignment,
  state,
  now,
}: {
  assignment: StudentAssignment;
  state: AssignmentState;
  now: number;
}) {
  const submission = assignment.submission;
  const due = dueTime(assignment);
  const max = assignment.marks ?? (rubricMax(assignment.rubric) || null);

  const meta = [
    assignment.subject || 'No subject',
    assignment.className,
    max ? `${formatNumber(max)} marks` : null,
  ].filter(Boolean) as string[];

  let timing: string;
  if (state === 'open') {
    timing = `Due ${formatDate(assignment.dueDate)} · ${formatCountdown(due - now)} left`;
  } else if (state === 'overdue') {
    timing = `Was due ${formatDate(assignment.dueDate)} · ${formatCountdown(now - due)} ago`;
  } else if (submission) {
    const late = isLate(assignment, submission);
    timing = `Handed in ${formatDate(submission.submittedAt)}${late ? ' · after the due date' : ''}`;
  } else {
    timing = `Due ${formatDate(assignment.dueDate)}`;
  }

  const awarded = submission?.marksObtained ?? (submission ? rubricAwarded(submission) : null);

  return (
    <div className="flex flex-col gap-3 px-4 py-4 md:flex-row md:items-center md:justify-between md:px-5">
      <div className="min-w-0 space-y-1 md:flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/studentdashboard/assignments/${assignment.id}`}
            className="min-w-0 truncate text-sm font-medium outline-none hover:underline focus-visible:underline"
          >
            {assignment.title}
          </Link>
          <RowBadge assignment={assignment} state={state} />
        </div>
        <p className="truncate text-xs text-muted-foreground">{meta.join(' · ')}</p>
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <CalendarClock className="size-3.5 shrink-0" />
          <span className="truncate">{timing}</span>
        </p>
      </div>

      <div className="flex shrink-0 flex-col gap-2 md:w-48 md:items-end">
        {state === 'graded' && max ? (
          <div className="w-full space-y-1.5 md:max-w-40">
            <p className="text-sm font-medium tabular md:text-right">{formatScore(awarded, max)}</p>
            <Meter value={awarded} max={max} label={`${assignment.title} score`} />
          </div>
        ) : null}
        <Button asChild variant={state === 'open' ? 'default' : 'outline'} className="h-9 w-full md:w-auto">
          <Link href={`/studentdashboard/assignments/${assignment.id}`}>
            {state === 'open' ? 'Hand in' : state === 'graded' ? 'Read feedback' : 'Open'}
          </Link>
        </Button>
      </div>
    </div>
  );
}

function RowBadge({ assignment, state }: { assignment: StudentAssignment; state: AssignmentState }) {
  const submission = assignment.submission;
  if (state === 'graded') return <StatusBadge status="graded" />;
  if (state === 'submitted') {
    return submission && isLate(assignment, submission) ? (
      <StatusBadge status="late">Handed in late</StatusBadge>
    ) : (
      <StatusBadge status="submitted">Handed in</StatusBadge>
    );
  }
  if (state === 'overdue') return <StatusBadge tone="danger">Not handed in</StatusBadge>;
  return <StatusBadge tone="info">Open</StatusBadge>;
}
