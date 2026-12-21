import { requireSchoolAuth } from '@/lib/school/authz';
import { jsonError, jsonOk, mapAuthzError } from '@/lib/school/http';
import { getStudentResultDetail } from '@/lib/results-service';

const AUTHZ_ERRORS = ['UNAUTHORIZED', 'FORBIDDEN', 'NO_WORKSPACE', 'WORKSPACE_SUSPENDED'];

/**
 * GET /api/results/:id
 *
 * One result belonging to the signed-in student. A result owned by anyone else
 * answers 404, exactly like a result that does not exist, so the endpoint
 * cannot be used to probe for other students' ids.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const ctx = await requireSchoolAuth();

    const result = await getStudentResultDetail(ctx.userId, id, ctx.workspaceId || undefined);
    if (!result) {
      return jsonError('NOT_FOUND', 'This result was not found.', 404);
    }

    return jsonOk(result);
  } catch (error) {
    if (error instanceof Error && AUTHZ_ERRORS.includes(error.message)) return mapAuthzError(error);
    console.error('[API_RESULT_BY_ID_ERROR]', error);
    return jsonError('RESULT_FAILED', 'This result could not be loaded.', 500);
  }
}
