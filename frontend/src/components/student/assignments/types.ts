/**
 * Shapes returned by `/api/student/assignments`, and the rules the student
 * screens derive from them.
 *
 * The grading vocabulary matches the teacher's side
 * (`src/components/school/assignments/types.ts`): a *submission* carries
 * `marksObtained`, a `feedbackComment` and one `RubricScore` per criterion; an
 * assignment's `marks` is what the work is out of.
 */

export type StudentRubricCriterion = {
  id: string;
  title: string;
  maxPoints: number;
  order: number;
};

export type StudentRubric = {
  id: string;
  title: string;
  criteria: StudentRubricCriterion[];
};

export type StudentRubricScore = {
  criterionId: string;
  points: number;
  comment: string | null;
};

/** One file handed in with a submission. `id` is an `UploadedFile` id. */
export type StudentAttachment = {
  id: string;
  name: string;
};

export type StudentSubmission = {
  id: string;
  textSubmission: string | null;
  /** `UploadedFile` ids. Use `attachments` to show them; these are for sending back. */
  uploadedFiles: string[];
  attachments: StudentAttachment[];
  submittedAt: string;
  updatedAt: string;
  marksObtained: number | null;
  /** "submitted" | "late" | "reviewed" */
  status: string;
  feedbackComment: string | null;
  reviewedAt: string | null;
  reviewedByName: string | null;
  rubricScores: StudentRubricScore[];
};

export type StudentAssignment = {
  id: string;
  title: string;
  description: string;
  subject: string | null;
  dueDate: string;
  /** What the whole assignment is out of, when the teacher set a total. */
  marks: number | null;
  attachments: string[];
  className: string | null;
  teacherName: string | null;
  rubric: StudentRubric | null;
  submission: StudentSubmission | null;
};

/* -------------------------------------------------------------------------- */
/* State                                                                       */
/* -------------------------------------------------------------------------- */

export type AssignmentState = 'open' | 'overdue' | 'submitted' | 'graded';

/**
 * The backend's own `status` field is computed from the *assignment's* total
 * marks, so every assignment with a total reads "Graded" whether or not the
 * teacher has marked it (backend/src/controllers/assignments.controller.ts).
 * These screens derive the state from the student's submission instead.
 */
export function assignmentState(assignment: StudentAssignment, now: number): AssignmentState {
  const submission = assignment.submission;
  if (submission) {
    return isGraded(submission) ? 'graded' : 'submitted';
  }
  return dueTime(assignment) < now ? 'overdue' : 'open';
}

export function isGraded(submission: StudentSubmission): boolean {
  return submission.marksObtained !== null || submission.reviewedAt !== null;
}

export function dueTime(assignment: StudentAssignment): number {
  const t = new Date(assignment.dueDate).getTime();
  return Number.isNaN(t) ? Number.MAX_SAFE_INTEGER : t;
}

/** A submission handed in after the deadline. */
export function isLate(assignment: StudentAssignment, submission: StudentSubmission): boolean {
  if (submission.status === 'late') return true;
  const at = new Date(submission.submittedAt).getTime();
  const due = dueTime(assignment);
  return Number.isFinite(at) && Number.isFinite(due) && at > due;
}

/**
 * `POST /api/assignments/submit` refuses anything after the due date and
 * refuses a second submission (backend/src/controllers/assignments.controller.ts).
 */
export function canSubmit(assignment: StudentAssignment, now: number): boolean {
  return assignment.submission === null && dueTime(assignment) > now;
}

/**
 * `PUT /api/assignments/submit/:id` allows a revision until the due date. It
 * does not refuse an already-marked submission, so these screens stop offering
 * revisions once the teacher has marked the work rather than silently
 * invalidating a grade.
 */
export function canRevise(assignment: StudentAssignment, now: number): boolean {
  const submission = assignment.submission;
  if (!submission) return false;
  return !isGraded(submission) && dueTime(assignment) > now;
}

/** Total points across a rubric's criteria. */
export function rubricMax(rubric: StudentRubric | null): number {
  if (!rubric) return 0;
  return rubric.criteria.reduce((sum, c) => sum + c.maxPoints, 0);
}

/** Points awarded across the criteria the teacher has scored. */
export function rubricAwarded(submission: StudentSubmission | null): number {
  if (!submission) return 0;
  return submission.rubricScores.reduce((sum, s) => sum + s.points, 0);
}

/**
 * Only values this app can actually open: the authenticated material file
 * route, or an external address. A submission's stored file strings are
 * client-supplied and nothing serves them, so anything else is shown as plain
 * text rather than a link that goes nowhere.
 */
export function openableHref(value: string): string | null {
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith('/api/')) return value;
  return null;
}

export function fileLabel(value: string): string {
  const withoutQuery = value.split('?')[0] ?? value;
  const parts = withoutQuery.split('/');
  return parts[parts.length - 1] || value;
}
