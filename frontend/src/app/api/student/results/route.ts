import { requireSchoolAuth } from '@/lib/school/authz';
import { jsonError, jsonOk, mapAuthzError } from '@/lib/school/http';
import { getStudentResults, summarizeResults } from '@/lib/results-service';

const AUTHZ_ERRORS = ['UNAUTHORIZED', 'FORBIDDEN', 'NO_WORKSPACE', 'WORKSPACE_SUSPENDED'];

/**
 * GET /api/student/results
 *
 * The signed-in student's results with the figures and the score-over-time
 * series the results screen draws.
 */
export async function GET() {
  try {
    const ctx = await requireSchoolAuth();
    const results = await getStudentResults(ctx.userId, ctx.workspaceId || undefined);

    return jsonOk({
      stats: summarizeResults(results),
      timelinePerformance: [...results]
        .filter((r) => r.percentage !== null && r.completedAt)
        .sort((a, b) => new Date(a.completedAt!).getTime() - new Date(b.completedAt!).getTime())
        .map((r) => ({ examName: r.title, percentage: r.percentage, completedAt: r.completedAt })),
      recentResults: results.slice(0, 5),
    });
  } catch (error) {
    if (error instanceof Error && AUTHZ_ERRORS.includes(error.message)) return mapAuthzError(error);
    console.error('[STUDENT_RESULTS_API_ERROR]', error);
    return jsonError('RESULTS_FAILED', 'Results could not be loaded.', 500);
  }
}
