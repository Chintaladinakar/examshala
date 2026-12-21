import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/app/page-header';
import { ExamQueue } from '@/components/student/home/exam-queue';
import { ResultsOverview } from '@/components/student/home/results-overview';
import { getStudentDashboardCached } from '@/lib/student/data';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function StudentDashboardPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get('session_token')?.value;
  const workspaceId = cookieStore.get('workspace_id')?.value;

  if (!token) redirect('/signin');

  // Shared with the student layout for this render, so the page costs no extra
  // backend call.
  const data = await getStudentDashboardCached(token, workspaceId);
  const firstName = (data.profile?.name ?? '').trim().split(/\s+/)[0];
  // The adapter falls back to a placeholder workspace name when the dashboard
  // call fails; don't present a placeholder as the student's institution.
  const workspaceName =
    data.workspaceName && data.workspaceName !== 'Student Portal' ? data.workspaceName : null;

  return (
    <>
      <PageHeader
        title={firstName ? `Welcome back, ${firstName}` : 'Home'}
        description={
          workspaceName
            ? `Your exams and results at ${workspaceName}.`
            : 'Your exams and your results.'
        }
      />

      <div className="space-y-6">
        <ExamQueue />
        <ResultsOverview />
      </div>
    </>
  );
}
