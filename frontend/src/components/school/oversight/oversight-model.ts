/**
 * Shapes the principal's oversight screens read.
 *
 * `/api/principal/ongoing-assessments` and `/api/principal/results` are
 * Next.js route handlers that count `Exam` and `ExamAttempt` rows directly;
 * these types mirror exactly what they return, so nothing on screen is derived
 * from a number the API did not send.
 */

export type LivePhase = 'live' | 'scheduled' | 'closed';

export type LiveAttempt = {
  id: string;
  studentId: string;
  studentName: string;
  /** in_progress | submitted | auto_submitted | evaluated */
  status: string;
  startedAt: string | null;
  submittedAt: string | null;
  violationCount: number;
  score: number | null;
  totalMarks: number | null;
  percentage: number | null;
  elapsedSeconds: number | null;
  /** Only for an attempt still open: the student's own countdown. */
  timeLeftSeconds: number | null;
};

export type LiveExam = {
  id: string;
  title: string;
  subject: string | null;
  examType: string;
  durationMinutes: number;
  passingPercentage: number | null;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  questionCount: number;
  classId: string;
  className: string | null;
  createdByName: string | null;
  phase: LivePhase;
  enrolled: number;
  inProgress: number;
  submitted: number;
  notStarted: number;
  violations: number;
  flagged: number;
  averagePercentage: number | null;
  attempts: LiveAttempt[];
};

export type OngoingAssessments = {
  asOf: string;
  exams: LiveExam[];
};

export const PHASE_LABEL: Record<LivePhase, string> = {
  live: 'Live now',
  scheduled: 'Starting later',
  closed: 'Recently closed',
};

/** Only "live" carries status colour; the other two are states, not news. */
export const PHASE_TONE: Record<LivePhase, 'info' | 'strong' | 'neutral'> = {
  live: 'info',
  scheduled: 'strong',
  closed: 'neutral',
};

/** Readable form of an attempt status, for a badge label. */
export function attemptStatusLabel(status: string): string {
  switch (status) {
    case 'in_progress':
      return 'Writing';
    case 'submitted':
      return 'Submitted';
    case 'auto_submitted':
      return 'Auto-submitted';
    case 'evaluated':
      return 'Marked';
    default:
      return status.replace(/_/g, ' ');
  }
}

export function isOpenAttempt(status: string): boolean {
  return status === 'in_progress';
}

/* -------------------------------------------------------------------------- */
/* Results                                                                     */
/* -------------------------------------------------------------------------- */

export type ResultsFilters = {
  classes: { id: string; name: string }[];
  subjects: string[];
  exams: { id: string; title: string; classId: string; subject: string | null; status: string }[];
};

export type ResultsSummary = {
  exams: number;
  publishedExams: number;
  pendingReview: number;
  attempts: number;
  students: number;
  averagePercentage: number | null;
  passRate: number | null;
  /** How many marked attempts the pass rate was measured over. */
  passMeasuredOn: number;
};

export type ClassResultRow = {
  classId: string;
  className: string;
  exams: number;
  attempts: number;
  averagePercentage: number | null;
};

export type SubjectResultRow = {
  subject: string;
  exams: number;
  attempts: number;
  averagePercentage: number | null;
};

export type ExamResultRow = {
  id: string;
  title: string;
  classId: string;
  className: string | null;
  subject: string | null;
  status: string;
  reviewStatus: string;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  passingPercentage: number | null;
  attempts: number;
  averagePercentage: number | null;
  highestPercentage: number | null;
  lowestPercentage: number | null;
};

export type TopPerformer = {
  attemptId: string;
  studentId: string;
  studentName: string;
  examId: string;
  examTitle: string | null;
  className: string | null;
  score: number | null;
  totalMarks: number | null;
  percentage: number | null;
};

export type InstitutionResults = {
  asOf: string;
  filters: ResultsFilters;
  summary: ResultsSummary;
  distribution: { label: string; count: number }[];
  byClass: ClassResultRow[];
  bySubject: SubjectResultRow[];
  byExam: ExamResultRow[];
  topPerformers: TopPerformer[];
};

/** Query string for `/api/principal/results`, omitting the unset filters. */
export function resultsPath(filters: { classId?: string; subject?: string; examId?: string }): string {
  const params = new URLSearchParams();
  if (filters.classId) params.set('classId', filters.classId);
  if (filters.subject) params.set('subject', filters.subject);
  if (filters.examId) params.set('examId', filters.examId);
  const qs = params.toString();
  return qs ? `/api/principal/results?${qs}` : '/api/principal/results';
}
