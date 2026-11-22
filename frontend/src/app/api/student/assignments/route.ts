import { requireSchoolAuth } from '@/lib/school/authz';
import { jsonError, jsonOk, mapAuthzError } from '@/lib/school/http';
import { loadStudentAssignments } from './query';

const AUTHZ_ERRORS = ['UNAUTHORIZED', 'FORBIDDEN', 'NO_WORKSPACE', 'WORKSPACE_SUSPENDED'];

/**
 * GET /api/student/assignments
 *
 * Every assignment set for the signed-in student's classes, each with its
 * rubric and the student's own submission, grade and feedback.
 */
export async function GET() {
  try {
    const ctx = await requireSchoolAuth();
    if (ctx.role !== 'student') return jsonError('FORBIDDEN', 'Only a student can read their own assignments.', 403);

    const assignments = await loadStudentAssignments(ctx.userId, ctx.workspaceId);
    return jsonOk(assignments);
  } catch (error) {
    if (error instanceof Error && AUTHZ_ERRORS.includes(error.message)) return mapAuthzError(error);
    console.error('[STUDENT_ASSIGNMENTS_API_ERROR]', error);
    return jsonError('ASSIGNMENTS_FAILED', 'Your assignments could not be loaded.', 500);
  }
}
