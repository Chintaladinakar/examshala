/**
 * Shapes returned by the exam engine the student actually sits:
 * `GET /api/exams/student/available` (backend `listAvailableExams`) and
 * `POST /api/exams/[id]/attempt` (backend `startAttempt`).
 */

export type StudentExamAttempt = {
  id: string;
  status: string;
  percentage: number | null;
};

export type StudentExam = {
  id: string;
  title: string;
  description: string | null;
  examType: string;
  subject: string | null;
  durationMinutes: number;
  passingPercentage: number | null;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  status: string;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  Class: { id: string; name: string } | null;
  _count: { examQuestions: number };
  attempts: StudentExamAttempt[];
  /** Sum of the marks on this exam's questions, added by the route handler. */
  totalMarks?: number | null;
};

export type AttemptQuestion = {
  examQuestionId: string;
  questionId: string;
  marks: number;
  type: string;
  questionText: string;
  options: unknown[] | null;
  selectedAnswer: unknown;
  markedForReview: boolean;
};

export type AttemptData = {
  attemptId: string;
  exam: { id: string; title: string; durationMinutes: number };
  timeRemainingSeconds: number;
  questions: AttemptQuestion[];
};

/** What a student can do with an exam right now. */
export type ExamPhase = 'live' | 'upcoming' | 'completed' | 'closed';

export function examAttempt(exam: StudentExam): StudentExamAttempt | null {
  return exam.attempts?.[0] ?? null;
}

export function examPhase(exam: StudentExam, now: number): ExamPhase {
  const attempt = examAttempt(exam);
  if (attempt && attempt.status !== 'in_progress') return 'completed';
  const start = exam.scheduledStart ? new Date(exam.scheduledStart).getTime() : null;
  const end = exam.scheduledEnd ? new Date(exam.scheduledEnd).getTime() : null;
  if (start !== null && !Number.isNaN(start) && now < start) return 'upcoming';
  if (end !== null && !Number.isNaN(end) && now > end) return 'closed';
  return 'live';
}

/** "3d 4h", "2h 10m", "4m", "under a minute" — for time until an exam opens. */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  if (total < 60) return 'under a minute';
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  if (hours > 0) return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  return `${minutes}m`;
}

const EXAM_TYPE_LABELS: Record<string, string> = {
  quiz: 'Quiz',
  class_test: 'Class test',
  unit_test: 'Unit test',
  practice: 'Practice',
  mock: 'Mock',
  final: 'Final',
};

export function examTypeLabel(type: string | null | undefined): string {
  if (!type) return 'Exam';
  return EXAM_TYPE_LABELS[type] ?? type.replace(/[_-]+/g, ' ').replace(/^./, (c) => c.toUpperCase());
}

/** Options come back as JSON; keep only the ones that can be shown as a choice. */
export function toOptionList(options: unknown): string[] | null {
  if (!Array.isArray(options)) return null;
  const list = options
    .filter((o) => o !== null && o !== undefined && typeof o !== 'object')
    .map((o) => String(o));
  return list.length > 0 ? list : null;
}

/** An answer counts as given when it is neither null/undefined nor an empty string. */
export function hasAnswer(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === 'string') return value.trim() !== '';
  if (Array.isArray(value)) return value.length > 0;
  return true;
}
