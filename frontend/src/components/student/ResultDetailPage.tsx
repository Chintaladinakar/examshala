import * as React from 'react';
import Link from 'next/link';
import { Meter } from '@/components/app/meter';
import { PageHeader } from '@/components/app/page-header';
import { DetailList, Panel } from '@/components/app/panel';
import { StatStrip, type Stat } from '@/components/app/stat-strip';
import { EmptyState } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { SCORE_TONE } from '@/components/student/results/score';
import { Button } from '@/components/ui/button';
import { formatDateTime, formatDuration, formatPercent, formatScore, pluralize } from '@/lib/format';
import type { StudentResultDetail } from '@/lib/results-service';

const BACK = { href: '/studentdashboard/results', label: 'Results' };

function answerBadge(isCorrect: boolean | null) {
  if (isCorrect === true) return <StatusBadge tone="success">Correct</StatusBadge>;
  if (isCorrect === false) return <StatusBadge tone="danger">Incorrect</StatusBadge>;
  return <StatusBadge tone="neutral">Awaiting review</StatusBadge>;
}

/**
 * One result of the signed-in student. The page passes `null` when the id does
 * not belong to them, which reads the same as a result that does not exist.
 */
export default function ResultDetailPage({
  result,
  failed = false,
  retryHref,
}: {
  result: StudentResultDetail | null;
  /** The lookup itself failed, which is not the same as "not yours". */
  failed?: boolean;
  retryHref?: string;
}) {
  if (failed) {
    return (
      <>
        <PageHeader back={BACK} title="Result" />
        <EmptyState
          title="This result didn’t load"
          description="The connection to the server failed. Try again in a moment."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              {retryHref && (
                <Button asChild>
                  <Link href={retryHref}>Try again</Link>
                </Button>
              )}
              <Button variant="outline" asChild>
                <Link href={BACK.href}>Back to results</Link>
              </Button>
            </div>
          }
          bordered
        />
      </>
    );
  }

  if (!result) {
    return (
      <>
        <PageHeader back={BACK} title="Result" />
        <EmptyState
          title="This result isn’t available"
          description="It may have been removed, or it belongs to another student. Your own results are all listed under Results."
          action={
            <Button variant="outline" asChild>
              <Link href={BACK.href}>Back to results</Link>
            </Button>
          }
          bordered
        />
      </>
    );
  }

  const marked = result.percentage !== null || result.score !== null;

  const stats: Stat[] = [
    {
      label: 'Score',
      value: marked ? formatScore(result.score, result.totalMarks) : '—',
      hint: marked ? undefined : 'Not marked yet',
    },
    {
      label: 'Percentage',
      value: result.percentage === null ? '—' : formatPercent(result.percentage),
    },
  ];
  if (result.rank !== null) {
    stats.push({
      label: 'Rank',
      value: `#${result.rank}`,
      hint: result.cohortSize ? `of ${pluralize(result.cohortSize, 'student')}` : undefined,
    });
  }
  if (result.timeTakenMinutes !== null) {
    stats.push({ label: 'Time taken', value: formatDuration(result.timeTakenMinutes) });
  }

  const details: { label: React.ReactNode; value: React.ReactNode }[] = [
    { label: 'Status', value: <StatusBadge status={result.status} /> },
  ];
  if (result.grade) details.push({ label: 'Grade', value: result.grade });
  if (result.passingPercentage !== null) {
    details.push({
      label: 'Pass mark',
      value: (
        <span className="tabular">
          {formatPercent(result.passingPercentage, 0)}
          {result.passed !== null && (
            <span className={result.passed ? 'text-success' : 'text-destructive'}>
              {result.passed ? ' · passed' : ' · not passed'}
            </span>
          )}
        </span>
      ),
    });
  }
  if (result.cohortAverage !== null) {
    details.push({
      label: 'Class average',
      value: (
        <span className="tabular">
          {formatPercent(result.cohortAverage)}
          {result.cohortSize ? (
            <span className="text-muted-foreground"> across {pluralize(result.cohortSize, 'attempt')}</span>
          ) : null}
        </span>
      ),
    });
  }
  if (result.completedAt) details.push({ label: 'Submitted', value: formatDateTime(result.completedAt) });
  if (result.violationCount !== null && result.violationCount > 0) {
    details.push({
      label: 'Tab switches',
      value: <span className="text-warning tabular">{pluralize(result.violationCount, 'time')} during the attempt</span>,
    });
  }

  const meta = [result.subject, result.className].filter(Boolean).join(' · ');

  return (
    <>
      <PageHeader back={BACK} title={result.title} description={meta || undefined} />

      <div className="space-y-6">
        <StatStrip stats={stats} />

        <Panel title="Overview">
          {result.percentage === null ? (
            <p className="text-sm text-muted-foreground">
              This attempt is with your teacher. The score appears here once it is marked.
            </p>
          ) : (
            <Meter value={result.percentage} toneByValue={SCORE_TONE} size="md" label="Score" />
          )}
          <DetailList className="mt-4" items={details} />
        </Panel>

        {result.feedback && (
          <Panel title="Teacher feedback">
            <p className="text-sm leading-relaxed">{result.feedback}</p>
          </Panel>
        )}

        {result.questions && result.questions.length > 0 && (
          <Panel
            title="Question review"
            description={`${pluralize(result.questions.length, 'question')} · your answers and the marks awarded`}
            flush
          >
            <ol className="divide-y">
              {result.questions.map((question, index) => (
                <li key={question.id} className="px-4 py-4 md:px-5">
                  <div className="flex items-start justify-between gap-4">
                    <p className="min-w-0 text-sm">
                      <span className="mr-2 text-muted-foreground tabular">{index + 1}.</span>
                      {question.questionText}
                    </p>
                    <span className="shrink-0 text-sm tabular">
                      {question.marksAwarded === null ? '—' : question.marksAwarded} / {question.marks}
                    </span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    {answerBadge(question.isCorrect)}
                    <p className="min-w-0 text-xs text-muted-foreground">
                      {question.yourAnswer ? (
                        <>
                          Your answer: <span className="text-foreground">{question.yourAnswer}</span>
                        </>
                      ) : (
                        'Not answered'
                      )}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </Panel>
        )}
      </div>
    </>
  );
}
