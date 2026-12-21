/** Shapes returned by the assignment routes under `/api/assignments`. */

export type ClassLite = { id: string; name: string };

export type AssignmentFeedback = {
  id: string;
  comment: string;
  createdAt: string;
  Creator?: { id: string; name: string; role: string } | null;
};

export type Assignment = {
  id: string;
  title: string;
  description: string;
  dueDate: string;
  classId: string;
  subject?: string | null;
  marks?: number | null;
  status?: string | null;
  attachments?: string[];
  createdAt?: string;
  Class?: ClassLite | null;
  Creator?: { id: string; name: string; role: string } | null;
  feedbacks?: AssignmentFeedback[];
  submissionCount: number;
  reviewedCount: number;
  pendingReviewCount: number;
};

/** One file handed in with a submission, resolved server-side from its `UploadedFile`. */
export type SubmissionAttachment = {
  id: string;
  name: string;
  mimeType?: string | null;
  sizeBytes?: number | null;
};

export type Submission = {
  id: string;
  fileUrl?: string | null;
  textSubmission?: string | null;
  /** `UploadedFile` ids as stored. Render `attachments`, which carries real names. */
  uploadedFiles?: string[];
  attachments?: SubmissionAttachment[];
  marksObtained?: number | null;
  status: string;
  feedbackComment?: string | null;
  submittedAt: string;
  reviewedAt?: string | null;
  plagiarismStatus?: string | null;
  plagiarismScore?: number | null;
  plagiarismReportUrl?: string | null;
  plagiarismCheckedAt?: string | null;
};

export type SubmissionRow = {
  studentId: string;
  name: string;
  email: string;
  isMissing: boolean;
  submission: Submission | null;
};

export type RubricCriterion = { id: string; title: string; maxPoints: number; order: number };
export type Rubric = { id: string; title: string; criteria: RubricCriterion[] };

/**
 * `GET /api/assignments/:id/rubric` answers `data: null` when an assignment has
 * no rubric, and `api()` hands back the whole envelope for a null payload, so
 * anything without a criteria array counts as "no rubric".
 */
export function asRubric(value: unknown): Rubric | null {
  if (!value || typeof value !== 'object') return null;
  const candidate = value as Partial<Rubric>;
  if (typeof candidate.id !== 'string' || !Array.isArray(candidate.criteria)) return null;
  return candidate as Rubric;
}

export const PLAGIARISM_STATUSES = ['not_checked', 'pending', 'checked', 'flagged'] as const;

export const PLAGIARISM_LABELS: Record<string, string> = {
  not_checked: 'Not checked',
  pending: 'Check running',
  checked: 'Checked, clear',
  flagged: 'Flagged',
};

/** A submission counts as late when the student handed it in after the deadline. */
export function isLate(submission: Submission, dueDate: string | null | undefined): boolean {
  if (submission.status === 'late') return true;
  if (!dueDate) return false;
  const due = new Date(dueDate).getTime();
  const at = new Date(submission.submittedAt).getTime();
  return Number.isFinite(due) && Number.isFinite(at) && at > due;
}

/** `datetime-local` input value for an ISO timestamp, in the reader's own timezone. */
export function toLocalInputValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
