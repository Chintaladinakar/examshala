/**
 * The older assessment format: a `Test` handed to a workspace through an
 * `AssessmentAssignment` (see `backend/prisma/schema.prisma`). Exams replaced
 * it. `GET /api/tutor/exams` is the only endpoint that reads these, and no
 * endpoint creates or changes one, so the screens are read-only.
 */

import type { ExamPhase } from '@/components/school/exams/exam-model';

export type TestAssignment = {
  id: string;
  assignedByName: string | null;
  assignedAt: string;
  scheduleWindowStart: string | null;
  scheduleWindowEnd: string | null;
  isReady: boolean;
  tutorInstructions: string | null;
  Test: { id: string; title: string; duration: number; instructions: string | null } | null;
};

export function assignmentPhase(a: TestAssignment, now = Date.now()): ExamPhase {
  if (!a.isReady) return 'draft';
  const start = a.scheduleWindowStart ? Date.parse(a.scheduleWindowStart) : null;
  const end = a.scheduleWindowEnd ? Date.parse(a.scheduleWindowEnd) : null;
  if (start !== null && !Number.isNaN(start) && start > now) return 'scheduled';
  if (end !== null && !Number.isNaN(end) && end < now) return 'completed';
  return 'live';
}
