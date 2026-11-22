'use client';

import * as React from 'react';
import { Meter } from '@/components/app/meter';
import { Panel } from '@/components/app/panel';
import {
  rubricAwarded,
  rubricMax,
  type StudentRubric,
  type StudentSubmission,
} from '@/components/student/assignments/types';
import { formatNumber, formatScore } from '@/lib/format';

/**
 * How the work is marked. Before marking this is the criteria and what each is
 * out of; afterwards the same rows carry the points awarded and any note the
 * teacher left on that criterion.
 */
export function RubricPanel({
  rubric,
  submission,
  graded,
}: {
  rubric: StudentRubric;
  submission: StudentSubmission | null;
  graded: boolean;
}) {
  const scores = React.useMemo(() => {
    const map = new Map<string, { points: number; comment: string | null }>();
    for (const s of submission?.rubricScores ?? []) map.set(s.criterionId, s);
    return map;
  }, [submission]);

  const max = rubricMax(rubric);
  const awarded = rubricAwarded(submission);
  const anyScored = scores.size > 0;

  return (
    <Panel
      title={rubric.title || 'How this is marked'}
      description={
        anyScored
          ? `Your teacher scored each criterion. ${formatScore(awarded, max)} across the rubric.`
          : `Your teacher marks against these criteria, ${formatNumber(max)} points in total.`
      }
      flush
    >
      <ul className="divide-y">
        {rubric.criteria.map((criterion) => {
          const score = scores.get(criterion.id);
          return (
            <li key={criterion.id} className="space-y-2 px-4 py-3.5 md:px-5">
              <div className="flex items-start justify-between gap-4">
                <p className="min-w-0 text-sm">{criterion.title}</p>
                <p className="shrink-0 text-sm tabular">
                  {score ? (
                    formatScore(score.points, criterion.maxPoints)
                  ) : (
                    <span className="text-muted-foreground">
                      {graded ? 'Not scored' : `out of ${formatNumber(criterion.maxPoints)}`}
                    </span>
                  )}
                </p>
              </div>
              {score && <Meter value={score.points} max={criterion.maxPoints} label={`${criterion.title} score`} />}
              {score?.comment && <p className="text-xs text-muted-foreground">{score.comment}</p>}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
