import { Suspense } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/app/page-header';
import { ListSkeleton } from '@/components/app/states';
import { Skeleton } from '@/components/ui/skeleton';
import { CalendarInteractive } from '@/components/student/CalendarInteractive';
import { toErrorInfo } from '@/components/student/error-info';
import { StudentErrorView } from '@/components/student/error-view';
import { getStudentCalendarEvents } from '@/lib/student/data';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

async function Calendar({
  token,
  workspaceId,
  year,
  month,
}: {
  token: string;
  workspaceId?: string;
  year: number;
  month: number;
}) {
  let events: Awaited<ReturnType<typeof getStudentCalendarEvents>> | null = null;
  let failure: unknown = null;
  try {
    events = await getStudentCalendarEvents(token, workspaceId, { year, month });
  } catch (err) {
    failure = err;
  }

  if (!events) return <StudentErrorView {...toErrorInfo(failure)} title="The calendar didn’t load" />;
  return <CalendarInteractive events={events} year={year} month={month} />;
}

export default async function StudentCalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string; month?: string }>;
}) {
  const cookieStore = await cookies();
  const token = cookieStore.get('session_token')?.value;
  const workspaceId = cookieStore.get('workspace_id')?.value;

  if (!token) redirect('/signin');

  const params = await searchParams;
  const now = new Date();
  const parsedYear = Number.parseInt(params.year ?? '', 10);
  const parsedMonth = Number.parseInt(params.month ?? '', 10);
  const year = Number.isFinite(parsedYear) && parsedYear > 1970 ? parsedYear : now.getFullYear();
  const month = Number.isFinite(parsedMonth) && parsedMonth >= 1 && parsedMonth <= 12 ? parsedMonth : now.getMonth() + 1;

  return (
    <>
      <PageHeader
        title="Calendar"
        description="Exams, assignment deadlines and announcements for your classes, month by month."
      />
      <Suspense
        key={`${year}-${month}`}
        fallback={
          <div className="space-y-6">
            <div className="rounded-xl border bg-card p-4">
              <Skeleton className="h-64 w-full" />
            </div>
            <div className="rounded-xl border bg-card">
              <ListSkeleton rows={3} />
            </div>
          </div>
        }
      >
        <Calendar token={token} workspaceId={workspaceId} year={year} month={month} />
      </Suspense>
    </>
  );
}
