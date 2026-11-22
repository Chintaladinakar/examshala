import { Suspense } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/app/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { toErrorInfo } from '@/components/student/error-info';
import { StudentErrorView } from '@/components/student/error-view';
import { TimetableInteractive } from '@/components/student/TimetableInteractive';
import { getStudentTimetable } from '@/lib/student/data';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

async function Timetable({ token, workspaceId }: { token: string; workspaceId?: string }) {
  let slots: Awaited<ReturnType<typeof getStudentTimetable>> | null = null;
  let failure: unknown = null;
  try {
    slots = await getStudentTimetable(token, workspaceId);
  } catch (err) {
    failure = err;
  }

  if (!slots) return <StudentErrorView {...toErrorInfo(failure)} title="The timetable didn’t load" />;
  const classCount = new Set(slots.map((s) => s.classId)).size;
  return <TimetableInteractive slots={slots} showClass={classCount > 1} />;
}

export default async function StudentTimetablePage() {
  const cookieStore = await cookies();
  const token = cookieStore.get('session_token')?.value;
  const workspaceId = cookieStore.get('workspace_id')?.value;

  if (!token) redirect('/signin');

  return (
    <>
      <PageHeader title="Timetable" description="Your weekly periods. The one running now is marked." />
      <Suspense
        fallback={
          <div className="rounded-xl border bg-card p-4">
            <Skeleton className="h-72 w-full" />
          </div>
        }
      >
        <Timetable token={token} workspaceId={workspaceId} />
      </Suspense>
    </>
  );
}
