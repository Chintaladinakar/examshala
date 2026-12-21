import type { StudentResult } from '@/lib/results-service';

/**
 * Meter thresholds for a percentage score: under 40 reads as a fail in most
 * Indian boards, under 60 as borderline. Used only where the number carries a
 * status; plain scores stay monochrome.
 */
export const SCORE_TONE = { danger: 40, warning: 60 } as const;

/** "Mathematics · 12 Nov 2026" style line under a result title. */
export function resultMeta(result: Pick<StudentResult, 'subject' | 'className'>): string | null {
  const parts = [result.subject, result.className].filter(Boolean) as string[];
  return parts.length ? parts.join(' · ') : null;
}

export function resultHref(result: Pick<StudentResult, 'id'>): string {
  return `/studentdashboard/results/${result.id}`;
}

/** True when the result still has no marks, so the UI shows "awaiting marks". */
export function isAwaitingMarks(result: Pick<StudentResult, 'percentage' | 'score'>): boolean {
  return result.percentage === null && result.score === null;
}

/**
 * Browser-side twin of the server summary in `lib/results-service`. It lives
 * here so a client screen can total the list it already holds without pulling
 * the Prisma-backed module into the browser bundle.
 */
export function summarizeResults(results: StudentResult[]): {
  examsCompleted: number;
  averageScore: number | null;
  highestScore: number | null;
} {
  const scored = results.filter((r) => r.percentage !== null);
  const round1 = (value: number) => Math.round(value * 10) / 10;
  return {
    examsCompleted: results.length,
    averageScore: scored.length ? round1(scored.reduce((sum, r) => sum + (r.percentage ?? 0), 0) / scored.length) : null,
    highestScore: scored.length ? round1(Math.max(...scored.map((r) => r.percentage ?? 0))) : null,
  };
}
