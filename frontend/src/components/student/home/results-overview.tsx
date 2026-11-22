'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, FileText } from 'lucide-react';
import { Meter } from '@/components/app/meter';
import { Panel } from '@/components/app/panel';
import { StatStrip } from '@/components/app/stat-strip';
import { EmptyState, ErrorState, ListSkeleton, StatSkeleton } from '@/components/app/states';
import { Button } from '@/components/ui/button';
import {
  isAwaitingMarks,
  resultHref,
  resultMeta,
  SCORE_TONE,
  summarizeResults,
} from '@/components/student/results/score';
import { useResource } from '@/hooks/use-resource';
import { formatDate, formatPercent, formatScore } from '@/lib/format';
import type { StudentResult } from '@/lib/results-service';

/**
 * The student's own figures and their latest results. Every number comes from
 * `/api/results`; nothing is shown that the API did not return.
 */
export function ResultsOverview() {
  const { data, error, loading, reload } = useResource<StudentResult[]>('/api/results');
  const results = React.useMemo(() => (Array.isArray(data) ? data : []), [data]);
  const summary = React.useMemo(() => summarizeResults(results), [results]);
  const recent = results.slice(0, 5);

  if (loading) {
    return (
      <div className="space-y-6">
        <StatSkeleton count={3} />
        <Panel title="Recent results" flush>
          <ListSkeleton rows={3} />
        </Panel>
      </div>
    );
  }

  if (error) {
    return (
      <Panel title="Recent results">
        <ErrorState error={error} title="Results didn’t load" onRetry={() => void reload()} />
      </Panel>
    );
  }

  return (
    <div className="space-y-6">
      {results.length > 0 && (
        <StatStrip
          stats={[
            { label: 'Exams taken', value: summary.examsCompleted, href: '/studentdashboard/results' },
            {
              label: 'Average score',
              value: summary.averageScore === null ? '—' : formatPercent(summary.averageScore),
              hint: summary.averageScore === null ? 'No marks yet' : 'Across every graded result',
            },
            {
              label: 'Best score',
              value: summary.highestScore === null ? '—' : formatPercent(summary.highestScore),
            },
          ]}
        />
      )}

      <Panel
        title="Recent results"
        description={results.length > 0 ? 'Your latest graded work.' : undefined}
        action={
          results.length > 0 ? (
            <Button variant="ghost" size="sm" asChild>
              <Link href="/studentdashboard/results">
                All results
                <ArrowRight />
              </Link>
            </Button>
          ) : undefined
        }
        flush
      >
        {recent.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No results yet"
            description="Once you sit an exam and it is marked, the score and the teacher's feedback appear here."
            action={
              <Button variant="outline" asChild>
                <Link href="/studentdashboard/exams">Go to exams</Link>
              </Button>
            }
          />
        ) : (
          <ul className="divide-y">
            {recent.map((result) => {
              const meta = resultMeta(result);
              const awaiting = isAwaitingMarks(result);
              return (
                <li key={result.id}>
                  <Link
                    href={resultHref(result)}
                    className="block px-4 py-3.5 outline-none transition-colors hover:bg-accent/50 focus-visible:bg-accent/50 md:px-5"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{result.title}</p>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {[meta, formatDate(result.completedAt)].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-medium tabular">
                          {awaiting ? 'Awaiting marks' : formatScore(result.score, result.totalMarks)}
                        </p>
                        {result.percentage !== null && (
                          <p className="text-xs text-muted-foreground tabular">{formatPercent(result.percentage)}</p>
                        )}
                      </div>
                    </div>
                    {result.percentage !== null && (
                      <Meter
                        value={result.percentage}
                        toneByValue={SCORE_TONE}
                        className="mt-3"
                        label={`${result.title} score`}
                      />
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}
