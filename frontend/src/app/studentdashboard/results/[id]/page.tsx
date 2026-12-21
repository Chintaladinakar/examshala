import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import ResultDetailPage from '@/components/student/ResultDetailPage';
import { logDeveloperError } from '@/lib/error-handler';
import { getStudentResultDetail, type StudentResultDetail } from '@/lib/results-service';
import { requireSchoolAuth } from '@/lib/school/authz';

export const dynamic = 'force-dynamic';

export default async function ResultDetailRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const token = (await cookies()).get('session_token')?.value;
  if (!token) redirect('/signin');

  const ctx = await requireSchoolAuth().catch(() => null);
  if (!ctx) redirect('/signin');

  // Reads through the same ownership-checked loader the API route uses, so the
  // page can never show another student's result.
  let result: StudentResultDetail | null = null;
  let failed = false;
  try {
    result = await getStudentResultDetail(ctx.userId, id, ctx.workspaceId || undefined);
  } catch (err) {
    logDeveloperError(err, { action: 'load', feature: 'student_result_detail' });
    failed = true;
  }

  return <ResultDetailPage result={result} failed={failed} retryHref={`/studentdashboard/results/${id}`} />;
}
