'use client';

import * as React from 'react';
import Link from 'next/link';
import { CalendarClock, FileText, RotateCw } from 'lucide-react';
import { EmptyState, ErrorState } from '@/components/app/states';
import { Panel } from '@/components/app/panel';
import { StatusBadge } from '@/components/app/status-badge';
import { ExamsSkeleton } from '@/components/student/ExamsSkeleton';
import {
  examAttempt,
  examPhase,
  examTypeLabel,
  formatCountdown,
  type ExamPhase,
  type StudentExam,
} from '@/components/student/exam/types';
import { Button } from '@/components/ui/button';
import { useResource } from '@/hooks/use-resource';
import { formatDateTime, formatDuration, formatPercent, pluralize } from '@/lib/format';

/** Re-renders the list on a slow beat so countdowns and windows stay true. */
function useNow(intervalMs = 30000) {
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

const SECTIONS: { phase: ExamPhase; title: string; description: string }[] = [
  { phase: 'live', title: 'Open now', description: 'Start when you are ready. The clock begins when you open the exam.' },
  { phase: 'upcoming', title: 'Scheduled', description: 'These open at the time your teacher set.' },
  { phase: 'completed', title: 'Completed', description: 'Exams you have already submitted.' },
  { phase: 'closed', title: 'Closed', description: 'The window for these has passed.' },
];

export function ExamsListInteractive() {
  const { data, error, loading, reload, refreshing } = useResource<StudentExam[]>('/api/exams/student/available');
  const now = useNow();

  const exams = React.useMemo(() => (Array.isArray(data) ? data : []), [data]);
  const grouped = React.useMemo(() => {
    const map: Record<ExamPhase, StudentExam[]> = { live: [], upcoming: [], completed: [], closed: [] };
    for (const exam of exams) map[examPhase(exam, now)].push(exam);
    map.live.sort((a, b) => timeOf(a.scheduledEnd) - timeOf(b.scheduledEnd));
    map.upcoming.sort((a, b) => timeOf(a.scheduledStart) - timeOf(b.scheduledStart));
    return map;
  }, [exams, now]);

  if (loading) return <ExamsSkeleton />;

  if (error) {
    return (
      <Panel>
        <ErrorState error={error} title="Your exams didn’t load" onRetry={() => void reload()} />
      </Panel>
    );
  }

  if (exams.length === 0) {
    return (
      <EmptyState
        bordered
        icon={FileText}
        title="No exams yet"
        description="Exams your teachers publish for your class appear here, with the time they open and how long you get."
        action={
          <Button variant="outline" onClick={() => void reload()}>
            <RotateCw />
            Check again
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      {refreshing && <p className="text-xs text-muted-foreground">Refreshing…</p>}
      {SECTIONS.map((section) => {
        const list = grouped[section.phase];
        if (list.length === 0) return null;
        return (
          <Panel key={section.phase} title={section.title} description={section.description} flush>
            <ul className="divide-y">
              {list.map((exam) => (
                <li key={exam.id}>
                  <ExamRow exam={exam} phase={section.phase} now={now} />
                </li>
              ))}
            </ul>
          </Panel>
        );
      })}
    </div>
  );
}

function timeOf(value: string | null): number {
  if (!value) return Number.MAX_SAFE_INTEGER;
  const t = new Date(value).getTime();
  return Number.isNaN(t) ? Number.MAX_SAFE_INTEGER : t;
}

function ExamRow({ exam, phase, now }: { exam: StudentExam; phase: ExamPhase; now: number }) {
  const attempt = examAttempt(exam);
  const inProgress = attempt?.status === 'in_progress';
  const questionCount = exam._count?.examQuestions ?? 0;

  const meta = [
    exam.Class?.name,
    examTypeLabel(exam.examType),
    formatDuration(exam.durationMinutes),
    questionCount > 0 ? pluralize(questionCount, 'question') : null,
    exam.totalMarks ? pluralize(exam.totalMarks, 'mark') : null,
  ].filter(Boolean) as string[];

  let schedule: string | null = null;
  if (phase === 'upcoming' && exam.scheduledStart) {
    schedule = `Opens ${formatDateTime(exam.scheduledStart)} · in ${formatCountdown(new Date(exam.scheduledStart).getTime() - now)}`;
  } else if (phase === 'live' && exam.scheduledEnd) {
    schedule = `Closes ${formatDateTime(exam.scheduledEnd)} · ${formatCountdown(new Date(exam.scheduledEnd).getTime() - now)} left to start`;
  } else if (phase === 'live') {
    schedule = 'Open until your teacher closes it';
  } else if (phase === 'closed' && exam.scheduledEnd) {
    schedule = `Closed ${formatDateTime(exam.scheduledEnd)}`;
  } else if (phase === 'completed' && exam.passingPercentage !== null) {
    schedule = `Pass mark ${exam.passingPercentage}%`;
  }

  return (
    <div className="flex flex-col gap-3 px-4 py-4 md:flex-row md:items-center md:justify-between md:px-5">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/studentdashboard/exams/${exam.id}`}
            className="truncate text-sm font-medium outline-none hover:underline focus-visible:underline"
          >
            {exam.title}
          </Link>
          {phase === 'completed' ? (
            <StatusBadge status={attempt?.status ?? 'submitted'} />
          ) : phase === 'live' ? (
            <StatusBadge status={inProgress ? 'in_progress' : 'live'}>{inProgress ? 'In progress' : 'Open'}</StatusBadge>
          ) : phase === 'upcoming' ? (
            <StatusBadge status="scheduled" />
          ) : (
            <StatusBadge status="closed" />
          )}
        </div>
        <p className="truncate text-xs text-muted-foreground">{meta.join(' · ')}</p>
        {schedule && (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <CalendarClock className="size-3.5 shrink-0" />
            <span className="truncate">{schedule}</span>
          </p>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-3 md:justify-end">
        {phase === 'completed' && attempt?.percentage !== null && attempt?.percentage !== undefined && (
          <span className="text-sm font-medium tabular">{formatPercent(attempt.percentage)}</span>
        )}
        <ExamAction exam={exam} phase={phase} inProgress={inProgress} />
      </div>
    </div>
  );
}

function ExamAction({ exam, phase, inProgress }: { exam: StudentExam; phase: ExamPhase; inProgress: boolean }) {
  if (phase === 'live') {
    return (
      <Button asChild className="h-9 w-full md:w-auto">
        <Link href={inProgress ? `/studentdashboard/exams/live/${exam.id}` : `/studentdashboard/exams/${exam.id}`}>
          {inProgress ? 'Resume' : 'Start'}
        </Link>
      </Button>
    );
  }
  if (phase === 'completed') {
    return (
      <Button asChild variant="outline" className="h-9 w-full md:w-auto">
        <Link href="/studentdashboard/results">View result</Link>
      </Button>
    );
  }
  return (
    <Button asChild variant="outline" className="h-9 w-full md:w-auto">
      <Link href={`/studentdashboard/exams/${exam.id}`}>View details</Link>
    </Button>
  );
}
