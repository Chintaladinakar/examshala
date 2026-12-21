import { NextRequest } from 'next/server';
import { requireSchoolAuth } from '@/lib/school/authz';
import { jsonError, jsonOk, mapAuthzError } from '@/lib/school/http';
import { loadStudentAssignment } from '../query';

const AUTHZ_ERRORS = ['UNAUTHORIZED', 'FORBIDDEN', 'NO_WORKSPACE', 'WORKSPACE_SUSPENDED'];

/**
 * GET /api/student/assignments/:id
 *
 * One assignment the signed-in student has been set, with its rubric criteria
 * and the student's own submission, per-criterion scores and feedback.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const ctx = await requireSchoolAuth();
    if (ctx.role !== 'student') return jsonError('FORBIDDEN', 'Only a student can read their own assignments.', 403);

    const assignment = await loadStudentAssignment(ctx.userId, ctx.workspaceId, id);
    if (!assignment) return jsonError('NOT_FOUND', 'This assignment was not set for your class.', 404);

    return jsonOk(assignment);
  } catch (error) {
    if (error instanceof Error && AUTHZ_ERRORS.includes(error.message)) return mapAuthzError(error);
    console.error('[STUDENT_ASSIGNMENT_API_ERROR]', error);
    return jsonError('ASSIGNMENT_FAILED', 'This assignment could not be loaded.', 500);
  }
}
