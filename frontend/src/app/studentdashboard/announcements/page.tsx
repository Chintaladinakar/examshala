import { Suspense } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/app/page-header';
import { ListSkeleton } from '@/components/app/states';
import { AnnouncementsList, AnnouncementsToolbar } from '@/components/student/AnnouncementsInteractive';
import { toErrorInfo } from '@/components/student/error-info';
import { StudentErrorView } from '@/components/student/error-view';
import { getStudentAnnouncements } from '@/lib/student/data';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

async function Announcements({
  token,
  workspaceId,
  search,
}: {
  token: string;
  workspaceId?: string;
  search: string;
}) {
  let announcements: Awaited<ReturnType<typeof getStudentAnnouncements>> | null = null;
  let failure: unknown = null;
  try {
    announcements = await getStudentAnnouncements(token, workspaceId, search || undefined);
  } catch (err) {
    failure = err;
  }

  if (!announcements) return <StudentErrorView {...toErrorInfo(failure)} title="Announcements didn’t load" />;
  return <AnnouncementsList announcements={announcements} search={search} />;
}

export default async function StudentAnnouncementsPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string }>;
}) {
  const cookieStore = await cookies();
  const token = cookieStore.get('session_token')?.value;
  const workspaceId = cookieStore.get('workspace_id')?.value;

  if (!token) redirect('/signin');

  const params = await searchParams;
  const search = (params.search ?? '').trim();

  return (
    <>
      <PageHeader title="Announcements" description="Notices your school has published for everyone." />
      <AnnouncementsToolbar initialSearch={search} />
      <Suspense key={search} fallback={<div className="rounded-xl border bg-card"><ListSkeleton rows={4} /></div>}>
        <Announcements token={token} workspaceId={workspaceId} search={search} />
      </Suspense>
    </>
  );
}
