import { Suspense } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/app/page-header';
import { toErrorInfo } from '@/components/student/error-info';
import { StudentErrorView } from '@/components/student/error-view';
import { ScheduleInteractive } from '@/components/student/ScheduleInteractive';
import { ScheduleSkeleton } from '@/components/student/ScheduleSkeleton';
import { getStudentSchedule } from '@/lib/student/data';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

async function Schedule({ token, workspaceId }: { token: string; workspaceId?: string }) {
  let data: Awaited<ReturnType<typeof getStudentSchedule>> | null = null;
  let failure: unknown = null;
  try {
    data = await getStudentSchedule(token, workspaceId);
  } catch (err) {
    failure = err;
  }

  if (!data) return <StudentErrorView {...toErrorInfo(failure)} title="Your schedule didn’t load" />;
  return <ScheduleInteractive data={data} />;
}

export default async function StudentSchedulePage() {
  const cookieStore = await cookies();
  const token = cookieStore.get('session_token')?.value;
  const workspaceId = cookieStore.get('workspace_id')?.value;

  if (!token) redirect('/signin');

  return (
    <>
      <PageHeader
        title="Exam schedule"
        description="Exams assigned to you and assignments with a due date, soonest first."
      />
      <Suspense fallback={<ScheduleSkeleton />}>
        <Schedule token={token} workspaceId={workspaceId} />
      </Suspense>
    </>
  );
}
