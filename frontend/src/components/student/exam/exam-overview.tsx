'use client';

import * as React from 'react';
import Link from 'next/link';
import { FileQuestion } from 'lucide-react';
import { PageHeader } from '@/components/app/page-header';
import { DetailList, Panel } from '@/components/app/panel';
import { EmptyState, ErrorState } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useResource } from '@/hooks/use-resource';
import { formatDateTime, formatDuration, formatPercent, pluralize } from '@/lib/format';
import { examAttempt, examPhase, examTypeLabel, formatCountdown, type StudentExam } from './types';

/**
 * What a student reads before the clock starts. The attempt itself is only
 * created by the runner, so opening this page costs no exam time.
 */
export function ExamOverview({ examId }: { examId: string }) {
  const { data, error, loading, reload } = useResource<StudentExam[]>('/api/exams/student/available');
  const [now, setNow] = React.useState(() => Date.now());

  React.useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  const exam = React.useMemo(
    () => (Array.isArray(data) ? data.find((e) => e.id === examId) ?? null : null),
    [data, examId]
  );

  if (loading) {
    return (
      <>
        <PageHeader title={<Skeleton className="h-7 w-64 max-w-full" />} back={{ href: '/studentdashboard/exams', label: 'Exams' }} />
        <div className="space-y-4" aria-busy="true" aria-label="Loading exam">
          <div className="space-y-3 rounded-xl border bg-card p-4 md:p-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-4 w-full max-w-sm" />
            ))}
          </div>
          <Skeleton className="h-11 w-40 rounded-lg" />
        </div>
      </>
    );
  }

  if (error) {
    return (
      <>
        <PageHeader title="Exam" back={{ href: '/studentdashboard/exams', label: 'Exams' }} />
        <Panel>
          <ErrorState error={error} title="This exam didn’t load" onRetry={() => void reload()} />
        </Panel>
      </>
    );
  }

  if (!exam) {
    return (
      <>
        <PageHeader title="Exam not available" back={{ href: '/studentdashboard/exams', label: 'Exams' }} />
        <EmptyState
          bordered
          icon={FileQuestion}
          title="This exam isn’t in your list"
          description="It may not be published for your class, or it may have been removed. Your exams list shows everything you can sit."
          action={
            <Button asChild variant="outline">
              <Link href="/studentdashboard/exams">Back to exams</Link>
            </Button>
          }
        />
      </>
    );
  }

  const phase = examPhase(exam, now);
  const attempt = examAttempt(exam);
  const inProgress = attempt?.status === 'in_progress';
  const questionCount = exam._count?.examQuestions ?? 0;

  const details: { label: React.ReactNode; value: React.ReactNode }[] = [
    { label: 'Class', value: exam.Class?.name ?? '—' },
    { label: 'Type', value: examTypeLabel(exam.examType) },
    { label: 'Duration', value: formatDuration(exam.durationMinutes) },
    { label: 'Questions', value: questionCount > 0 ? pluralize(questionCount, 'question') : 'Not set yet' },
  ];
  if (exam.totalMarks) details.push({ label: 'Total marks', value: pluralize(exam.totalMarks, 'mark') });
  if (exam.subject) details.splice(1, 0, { label: 'Subject', value: exam.subject });
  if (exam.scheduledStart) details.push({ label: 'Opens', value: formatDateTime(exam.scheduledStart) });
  if (exam.scheduledEnd) details.push({ label: 'Closes', value: formatDateTime(exam.scheduledEnd) });
  if (exam.passingPercentage !== null && exam.passingPercentage !== undefined) {
    details.push({ label: 'Pass mark', value: `${exam.passingPercentage}%` });
  }
  if (phase === 'completed') {
    details.push({
      label: 'Your score',
      value:
        attempt?.percentage !== null && attempt?.percentage !== undefined
          ? formatPercent(attempt.percentage)
          : 'Waiting for marking',
    });
  }

  return (
    <>
      <PageHeader
        title={exam.title}
        description={[exam.Class?.name, examTypeLabel(exam.examType)].filter(Boolean).join(' · ')}
        back={{ href: '/studentdashboard/exams', label: 'Exams' }}
        actions={
          phase === 'completed' ? (
            <StatusBadge status={attempt?.status ?? 'submitted'} />
          ) : phase === 'live' ? (
            <StatusBadge status={inProgress ? 'in_progress' : 'live'}>{inProgress ? 'In progress' : 'Open now'}</StatusBadge>
          ) : phase === 'upcoming' ? (
            <StatusBadge status="scheduled" />
          ) : (
            <StatusBadge status="closed" />
          )
        }
      />

      <div className="space-y-4">
        <Panel title="Details">
          <DetailList items={details} />
        </Panel>

        {exam.description && (
          <Panel title="From your teacher">
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{exam.description}</p>
          </Panel>
        )}

        <Panel title="How this exam works">
          <ul className="space-y-2.5 text-sm text-muted-foreground">
            <li>Your clock starts the moment the exam opens and keeps running on the server, even if this page closes.</li>
            <li>Every answer saves as you give it. If the connection drops, answers are kept on this device and sent when it comes back.</li>
            <li>You can move between questions in any order and mark any of them for review.</li>
            <li>Leaving the exam tab is recorded with your attempt. Nothing is submitted for you because of it.</li>
            <li>When the clock reaches zero the exam submits itself with everything you have answered.</li>
          </ul>
        </Panel>

        <div className="flex flex-wrap gap-2">
          {phase === 'live' && (
            <Button asChild className="h-11 w-full sm:w-auto">
              <Link href={`/studentdashboard/exams/live/${exam.id}`}>{inProgress ? 'Resume exam' : 'Start exam'}</Link>
            </Button>
          )}
          {phase === 'upcoming' && exam.scheduledStart && (
            <p className="text-sm text-muted-foreground">
              This exam opens in {formatCountdown(new Date(exam.scheduledStart).getTime() - now)}. The Start button appears
              here when it does.
            </p>
          )}
          {phase === 'closed' && (
            <p className="text-sm text-muted-foreground">
              The window for this exam has closed. Ask your teacher if you think this is wrong.
            </p>
          )}
          {phase === 'completed' && (
            <Button asChild className="h-11 w-full sm:w-auto">
              <Link href="/studentdashboard/results">View result</Link>
            </Button>
          )}
          <Button asChild variant="outline" className="h-11 w-full sm:w-auto">
            <Link href="/studentdashboard/exams">Back to exams</Link>
          </Button>
        </div>
      </div>
    </>
  );
}
