import { prisma } from '@/lib/prisma';
import { requireSchoolAuth } from '@/lib/school/authz';
import { jsonError, jsonOk, mapAuthzError } from '@/lib/school/http';
import { getStudentResults } from '@/lib/results-service';

const AUTHZ_ERRORS = ['UNAUTHORIZED', 'FORBIDDEN', 'NO_WORKSPACE', 'WORKSPACE_SUSPENDED'];

/**
 * GET /api/results
 *
 * Students get their own merged results (exam attempts + result records).
 * Teachers and principals get the workspace's result records with the student
 * named. Never falls back to sample data: an empty list is an empty list.
 */
export async function GET() {
  try {
    const ctx = await requireSchoolAuth();

    if (ctx.role === 'student') {
      const results = await getStudentResults(ctx.userId, ctx.workspaceId || undefined);
      return jsonOk(results);
    }

    const results = await prisma.result.findMany({
      where: { student: { workspaceId: ctx.workspaceId } },
      include: { student: { select: { name: true, email: true } } },
      orderBy: { createdAt: 'desc' },
    });

    return jsonOk(
      results.map((r) => ({
        ...r,
        studentName: r.student?.name ?? 'Unknown student',
        studentEmail: r.student?.email ?? '',
      }))
    );
  } catch (error) {
    if (error instanceof Error && AUTHZ_ERRORS.includes(error.message)) return mapAuthzError(error);
    console.error('[API_RESULTS_ERROR]', error);
    return jsonError('RESULTS_FAILED', 'Results could not be loaded.', 500);
  }
}

/**
 * POST /api/results
 *
 * Records a result for the signed-in student. Used by the legacy test runner.
 * The student is always taken from the session, never from the request body.
 */
export async function POST(request: Request) {
  try {
    const ctx = await requireSchoolAuth();

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return jsonError('INVALID_BODY', 'Send the result as JSON.', 400);
    }

    const { examId, subject, score, totalMarks, percentage, grade, status, feedback, timeTaken } = body as Record<
      string,
      unknown
    >;

    const scoreValue = Number(score);
    const totalValue = Number(totalMarks);
    if (typeof subject !== 'string' || !subject.trim() || !Number.isFinite(scoreValue) || !Number.isFinite(totalValue) || totalValue <= 0) {
      return jsonError('INVALID_BODY', 'A subject, a score and the total marks are required.', 400);
    }

    const percentValue = Number(percentage);
    const newResult = await prisma.result.create({
      data: {
        studentId: ctx.userId,
        workspaceId: ctx.workspaceId || null,
        examId: typeof examId === 'string' && examId ? examId : 'custom-exam',
        subject: subject.trim(),
        score: Math.round(scoreValue),
        totalMarks: Math.round(totalValue),
        percentage: Number.isFinite(percentValue) ? percentValue : Math.round((scoreValue / totalValue) * 1000) / 10,
        grade: typeof grade === 'string' && grade ? grade : '—',
        status: typeof status === 'string' && status ? status : 'completed',
        feedback: typeof feedback === 'string' && feedback ? feedback : null,
        timeTaken: Number.isFinite(Number(timeTaken)) ? Math.round(Number(timeTaken)) : null,
      },
    });

    return jsonOk(newResult, { status: 201 });
  } catch (error) {
    if (error instanceof Error && AUTHZ_ERRORS.includes(error.message)) return mapAuthzError(error);
    console.error('[API_RESULTS_POST_ERROR]', error);
    return jsonError('RESULT_SAVE_FAILED', 'The result could not be saved.', 500);
  }
}
