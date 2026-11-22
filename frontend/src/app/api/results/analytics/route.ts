import { requireSchoolAuth } from '@/lib/school/authz';
import { jsonError, jsonOk, mapAuthzError } from '@/lib/school/http';
import { getStudentResults, summarizeResults } from '@/lib/results-service';

const AUTHZ_ERRORS = ['UNAUTHORIZED', 'FORBIDDEN', 'NO_WORKSPACE', 'WORKSPACE_SUSPENDED'];

/**
 * GET /api/results/analytics
 *
 * Figures over the signed-in student's own results. Returns zero and null
 * rather than sample numbers when the student has no results yet.
 */
export async function GET() {
  try {
    const ctx = await requireSchoolAuth();
    const results = await getStudentResults(ctx.userId, ctx.workspaceId || undefined);
    return jsonOk(summarizeResults(results));
  } catch (error) {
    if (error instanceof Error && AUTHZ_ERRORS.includes(error.message)) return mapAuthzError(error);
    console.error('[API_RESULTS_ANALYTICS_ERROR]', error);
    return jsonError('ANALYTICS_FAILED', 'These figures could not be loaded.', 500);
  }
}
