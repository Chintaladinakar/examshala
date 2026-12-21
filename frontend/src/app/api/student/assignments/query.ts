import { prisma } from '@/lib/prisma';

/**
 * Reads the signed-in student's assignments straight from Postgres.
 *
 * The Express endpoints a student may call (`GET /api/assignments`,
 * `GET /api/assignments/:id`) return the assignment and the bare bones of the
 * student's submission, but never the grade, the feedback, the rubric or the
 * per-criterion scores — so a student could not see how their work was marked.
 * Rather than change those contracts, these route handlers query the database
 * the way `/api/student/results` already does, and scope every read to the
 * student's own classes inside their own workspace.
 */

export type AssignmentRecord = NonNullable<Awaited<ReturnType<typeof loadStudentAssignment>>>;

const assignmentSelect = {
  id: true,
  title: true,
  description: true,
  subject: true,
  dueDate: true,
  marks: true,
  attachments: true,
  Class: { select: { id: true, name: true } },
  Creator: { select: { name: true } },
  rubric: {
    select: {
      id: true,
      title: true,
      criteria: { select: { id: true, title: true, maxPoints: true, order: true }, orderBy: { order: 'asc' as const } },
    },
  },
} as const;

const submissionSelect = {
  id: true,
  textSubmission: true,
  uploadedFiles: true,
  submittedAt: true,
  updatedAt: true,
  marksObtained: true,
  status: true,
  feedbackComment: true,
  reviewedAt: true,
  ReviewedBy: { select: { name: true } },
  rubricScores: { select: { criterionId: true, points: true, comment: true } },
} as const;

/** The classes this student is enrolled in, inside the given workspace. */
async function studentClassIds(studentId: string, workspaceId: string): Promise<string[]> {
  const links = await prisma.classStudent.findMany({ where: { studentId }, select: { classId: true } });
  if (links.length === 0) return [];
  const classes = await prisma.class.findMany({
    where: { id: { in: links.map((l) => l.classId) }, workspaceId },
    select: { id: true },
  });
  return classes.map((c) => c.id);
}

/**
 * Original filenames for the `UploadedFile` ids a set of submissions carries.
 *
 * `uploadedFiles` stores ids, not names (the id is all the submit endpoint accepts), so
 * a screen that listed them raw would show a column of UUIDs. Resolved in one query for
 * the whole page and scoped to the workspace, so an id that does not belong here simply
 * has no name and is left out of the list rather than rendered as a dead row.
 */
async function attachmentNames(ids: string[], workspaceId: string): Promise<Map<string, string>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const files = await prisma.uploadedFile.findMany({
    where: { id: { in: unique }, workspaceId },
    select: { id: true, originalName: true },
  });
  return new Map(files.map((f) => [f.id, f.originalName]));
}

function serializeSubmission(submission: {
  id: string;
  textSubmission: string | null;
  uploadedFiles: string[];
  submittedAt: Date;
  updatedAt: Date;
  marksObtained: number | null;
  status: string;
  feedbackComment: string | null;
  reviewedAt: Date | null;
  ReviewedBy: { name: string } | null;
  rubricScores: { criterionId: string; points: number; comment: string | null }[];
}, names: Map<string, string>) {
  return {
    id: submission.id,
    textSubmission: submission.textSubmission,
    // `fileUrl` is not exposed: it duplicates the first id in `uploadedFiles`, and the
    // route that serves a submission's bytes takes the submission and the file id.
    uploadedFiles: submission.uploadedFiles,
    // Only ids with a resolved name are offered, so nothing renders as a dead link.
    attachments: submission.uploadedFiles
      .filter((id) => names.has(id))
      .map((id) => ({ id, name: names.get(id)! })),
    submittedAt: submission.submittedAt.toISOString(),
    updatedAt: submission.updatedAt.toISOString(),
    marksObtained: submission.marksObtained,
    status: submission.status,
    feedbackComment: submission.feedbackComment,
    reviewedAt: submission.reviewedAt ? submission.reviewedAt.toISOString() : null,
    reviewedByName: submission.ReviewedBy?.name ?? null,
    rubricScores: submission.rubricScores,
  };
}

type RawAssignment = {
  id: string;
  title: string;
  description: string;
  subject: string | null;
  dueDate: Date;
  marks: number | null;
  attachments: string[];
  Class: { id: string; name: string } | null;
  Creator: { name: string } | null;
  rubric: { id: string; title: string; criteria: { id: string; title: string; maxPoints: number; order: number }[] } | null;
  submissions: Parameters<typeof serializeSubmission>[0][];
};

function serializeAssignment(assignment: RawAssignment, names: Map<string, string>) {
  const mine = assignment.submissions[0];
  return {
    id: assignment.id,
    title: assignment.title,
    description: assignment.description,
    subject: assignment.subject,
    dueDate: assignment.dueDate.toISOString(),
    marks: assignment.marks,
    attachments: assignment.attachments,
    className: assignment.Class?.name ?? null,
    teacherName: assignment.Creator?.name ?? null,
    rubric: assignment.rubric,
    submission: mine ? serializeSubmission(mine, names) : null,
  };
}

export async function loadStudentAssignments(studentId: string, workspaceId: string) {
  const classIds = await studentClassIds(studentId, workspaceId);
  const rows = await prisma.assignment.findMany({
    where: {
      OR: [
        ...(classIds.length > 0 ? [{ classId: { in: classIds } }] : []),
        { studentId, Class: { workspaceId } },
      ],
    },
    select: { ...assignmentSelect, submissions: { where: { studentId }, select: submissionSelect, take: 1 } },
    orderBy: { dueDate: 'asc' },
    take: 200,
  });
  const names = await attachmentNames(
    rows.flatMap((r) => r.submissions.flatMap((s) => s.uploadedFiles)),
    workspaceId
  );
  return rows.map((row) => serializeAssignment(row, names));
}

/** One assignment, or `null` when it is not this student's to read. */
export async function loadStudentAssignment(studentId: string, workspaceId: string, assignmentId: string) {
  const classIds = await studentClassIds(studentId, workspaceId);
  const row = await prisma.assignment.findFirst({
    where: {
      id: assignmentId,
      OR: [
        ...(classIds.length > 0 ? [{ classId: { in: classIds } }] : []),
        { studentId, Class: { workspaceId } },
      ],
    },
    select: { ...assignmentSelect, submissions: { where: { studentId }, select: submissionSelect, take: 1 } },
  });
  if (!row) return null;
  const names = await attachmentNames(
    row.submissions.flatMap((s) => s.uploadedFiles),
    workspaceId
  );
  return serializeAssignment(row, names);
}
