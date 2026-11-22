import { Suspense } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/app/page-header';
import { ListSkeleton, StatSkeleton } from '@/components/app/states';
import { AttendanceInteractive } from '@/components/student/AttendanceInteractive';
import { toErrorInfo } from '@/components/student/error-info';
import { StudentErrorView } from '@/components/student/error-view';
import { getStudentAttendance } from '@/lib/student/data';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

async function Attendance({ token, workspaceId }: { token: string; workspaceId?: string }) {
  let data: Awaited<ReturnType<typeof getStudentAttendance>> | null = null;
  let failure: unknown = null;
  try {
    data = await getStudentAttendance(token, workspaceId);
  } catch (err) {
    failure = err;
  }

  if (!data) return <StudentErrorView {...toErrorInfo(failure)} title="Attendance didn’t load" />;
  return <AttendanceInteractive data={data} />;
}

export default async function StudentAttendancePage() {
  const cookieStore = await cookies();
  const token = cookieStore.get('session_token')?.value;
  const workspaceId = cookieStore.get('workspace_id')?.value;

  if (!token) redirect('/signin');

  return (
    <>
      <PageHeader title="Attendance" description="Every session your teachers have marked, and your running rate." />
      <Suspense
        fallback={
          <div className="space-y-6">
            <StatSkeleton count={4} />
            <div className="rounded-xl border bg-card">
              <ListSkeleton rows={5} />
            </div>
          </div>
        }
      >
        <Attendance token={token} workspaceId={workspaceId} />
      </Suspense>
    </>
  );
}
