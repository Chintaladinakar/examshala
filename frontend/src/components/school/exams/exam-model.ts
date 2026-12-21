/**
 * Exam shapes and lifecycle, matching `model Exam` in
 * `backend/prisma/schema.prisma` and `backend/src/controllers/exams.controller.ts`.
 *
 * The API stores three statuses (draft, published, archived) plus an optional
 * schedule window. What a teacher thinks of as "scheduled", "live" and
 * "completed" are all `published` — they are derived here, never invented.
 */

import type { Question } from '@/components/school/question-bank/question-model';
import { formatDateTime } from '@/lib/format';

export type ClassLite = { id: string; name: string };

export type Exam = {
  id: string;
  title: string;
  description?: string | null;
  examType: string;
  subject?: string | null;
  status: string;
  reviewStatus: string;
  reviewNote?: string | null;
  durationMinutes: number;
  passingPercentage?: number | null;
  shuffleQuestions?: boolean;
  shuffleOptions?: boolean;
  scheduledStart?: string | null;
  scheduledEnd?: string | null;
  createdAt?: string;
  Class?: ClassLite | null;
  _count?: { examQuestions: number; attempts: number };
};

export type ExamQuestion = {
  id: string;
  questionId: string;
  order: number;
  marks: number;
  negativeMarks: number;
  Question: Question;
};

export type ExamDetail = Exam & { examQuestions: ExamQuestion[] };

export type ExamResults = {
  average: number | null;
  highest: number | null;
  lowest: number | null;
  attemptCount: number;
  leaderboard: {
    rank: number;
    studentId: string;
    name: string;
    score: number | null;
    totalMarks: number | null;
    percentage: number | null;
  }[];
};

export const EXAM_TYPES = [
  { value: 'quiz', label: 'Quiz' },
  { value: 'class_test', label: 'Class test' },
  { value: 'unit_test', label: 'Unit test' },
  { value: 'practice', label: 'Practice' },
  { value: 'mock', label: 'Mock exam' },
  { value: 'final', label: 'Final exam' },
] as const;

export function examTypeLabel(value: string): string {
  return EXAM_TYPES.find((t) => t.value === value)?.label ?? value.replace(/_/g, ' ');
}

export type ExamPhase = 'draft' | 'scheduled' | 'live' | 'completed' | 'closed';

export const PHASES: { value: ExamPhase; label: string }[] = [
  { value: 'draft', label: 'Draft' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'live', label: 'Live' },
  { value: 'completed', label: 'Completed' },
  { value: 'closed', label: 'Closed' },
];

export function examPhase(exam: Pick<Exam, 'status' | 'scheduledStart' | 'scheduledEnd'>, now = Date.now()): ExamPhase {
  if (exam.status === 'archived') return 'closed';
  if (exam.status !== 'published') return 'draft';
  const start = exam.scheduledStart ? Date.parse(exam.scheduledStart) : null;
  const end = exam.scheduledEnd ? Date.parse(exam.scheduledEnd) : null;
  if (start !== null && !Number.isNaN(start) && start > now) return 'scheduled';
  if (end !== null && !Number.isNaN(end) && end < now) return 'completed';
  return 'live';
}

export function phaseLabel(phase: ExamPhase): string {
  return PHASES.find((p) => p.value === phase)?.label ?? phase;
}

/** One line describing the schedule window, or how it is open. */
export function scheduleLabel(exam: Pick<Exam, 'scheduledStart' | 'scheduledEnd'>): string {
  const { scheduledStart, scheduledEnd } = exam;
  if (!scheduledStart && !scheduledEnd) return 'Open whenever published';
  if (scheduledStart && scheduledEnd) return `${formatDateTime(scheduledStart)} — ${formatDateTime(scheduledEnd)}`;
  if (scheduledStart) return `Opens ${formatDateTime(scheduledStart)}`;
  return `Closes ${formatDateTime(scheduledEnd)}`;
}

/** `datetime-local` wants `YYYY-MM-DDTHH:mm` in the viewer's own timezone. */
export function toLocalInputValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Which transitions the API will accept for this exam right now.
 *
 * Publishing needs at least one question, and — for anyone who is not a
 * principal — an approved review. Deleting is refused once a student has
 * attempted it. Everything here mirrors `updateExamStatus` and `deleteExam`.
 */
export function examActions(
  exam: Pick<Exam, 'status' | 'reviewStatus' | 'scheduledStart' | 'scheduledEnd'>,
  opts: { isPrincipal: boolean; questionCount: number; attemptCount: number }
) {
  const approved = exam.reviewStatus === 'approved';
  let publishBlocked: string | null = null;
  if (opts.questionCount === 0) publishBlocked = 'Add at least one question before publishing.';
  else if (!approved && !opts.isPrincipal)
    publishBlocked =
      exam.reviewStatus === 'rejected'
        ? 'A principal sent this exam back, so it cannot be published.'
        : 'A principal has to approve this exam before it can be published.';

  return {
    phase: examPhase(exam),
    canPublish: exam.status !== 'published',
    publishBlocked,
    canReschedule: exam.status === 'published',
    canClose: exam.status === 'published',
    canReopen: exam.status === 'archived',
    canDelete: opts.attemptCount === 0,
    canApprove: opts.isPrincipal && exam.reviewStatus !== 'approved',
    canSendBack: opts.isPrincipal && exam.reviewStatus === 'pending',
    awaitingApproval: exam.reviewStatus === 'pending',
    sentBack: exam.reviewStatus === 'rejected',
  };
}

export function totalMarks(questions: { marks: number }[]): number {
  return questions.reduce((sum, q) => sum + (Number.isFinite(q.marks) ? q.marks : 0), 0);
}
