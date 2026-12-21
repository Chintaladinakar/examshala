import * as React from 'react';
import { Meter } from '@/components/app/meter';
import { SCORE_TONE } from '@/components/student/results/score';
import { formatPercent, pluralize } from '@/lib/format';
import type { StudentResult } from '@/lib/results-service';

export type SubjectRow = {
  subject: string;
  count: number;
  average: number | null;
};

/** Averages per subject, best first. Only marked results count. */
export function subjectRows(results: StudentResult[]): SubjectRow[] {
  const bySubject = new Map<string, { total: number; scored: number; count: number }>();
  for (const result of results) {
    const subject = result.subject?.trim();
    if (!subject) continue;
    const entry = bySubject.get(subject) ?? { total: 0, scored: 0, count: 0 };
    entry.count += 1;
    if (result.percentage !== null) {
      entry.total += result.percentage;
      entry.scored += 1;
    }
    bySubject.set(subject, entry);
  }

  return Array.from(bySubject.entries())
    .map(([subject, { total, scored, count }]) => ({
      subject,
      count,
      average: scored ? Math.round((total / scored) * 10) / 10 : null,
    }))
    .sort((a, b) => (b.average ?? -1) - (a.average ?? -1));
}

export function SubjectBreakdown({ rows }: { rows: SubjectRow[] }) {
  return (
    <ul className="divide-y">
      {rows.map((row) => (
        <li key={row.subject} className="px-4 py-3.5 md:px-5">
          <div className="flex items-baseline justify-between gap-4">
            <p className="truncate text-sm font-medium">{row.subject}</p>
            <p className="shrink-0 text-sm tabular">{row.average === null ? '—' : formatPercent(row.average)}</p>
          </div>
          <Meter
            value={row.average ?? 0}
            toneByValue={SCORE_TONE}
            className="mt-2.5"
            label={`${row.subject} average`}
          />
          <p className="mt-2 text-xs text-muted-foreground">{pluralize(row.count, 'result')}</p>
        </li>
      ))}
    </ul>
  );
}
