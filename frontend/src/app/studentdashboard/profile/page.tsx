import { Suspense } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/app/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { toErrorInfo } from '@/components/student/error-info';
import { StudentErrorView } from '@/components/student/error-view';
import ProfileTabsController, { type StudentParentLink } from '@/components/student/ProfileTabsController';
import { getStudentParents, getStudentProfile } from '@/lib/student/data';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

async function Profile({ token, workspaceId }: { token: string; workspaceId?: string }) {
  let profile: Awaited<ReturnType<typeof getStudentProfile>> | null = null;
  let parents: StudentParentLink[] = [];
  let failure: unknown = null;
  // The profile is required; a failing parents call must not take the page down.
  const [profileResult, parentsResult] = await Promise.allSettled([
    getStudentProfile(token, workspaceId),
    getStudentParents(token),
  ]);
  if (profileResult.status === 'fulfilled') profile = profileResult.value;
  else failure = profileResult.reason;
  if (parentsResult.status === 'fulfilled') parents = (parentsResult.value as StudentParentLink[]) ?? [];

  if (!profile) return <StudentErrorView {...toErrorInfo(failure)} title="Your profile didn’t load" />;
  return <ProfileTabsController initialProfile={profile} initialParents={parents} />;
}

export default async function StudentProfilePage() {
  const cookieStore = await cookies();
  const token = cookieStore.get('session_token')?.value;
  const workspaceId = cookieStore.get('workspace_id')?.value;

  if (!token) redirect('/signin');

  return (
    <>
      <PageHeader title="Profile" description="Your details at this school, and who can follow your progress." />
      <Suspense
        fallback={
          <div className="space-y-6">
            <Skeleton className="h-8 w-48" />
            <div className="flex gap-5 rounded-xl border bg-card p-4 md:p-5">
              <Skeleton className="size-20 rounded-xl" />
              <div className="flex-1 space-y-3">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-3.5 w-64 max-w-full" />
                <Skeleton className="h-8 w-32" />
              </div>
            </div>
            <div className="space-y-3 rounded-xl border bg-card p-4 md:p-5">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-24 w-full" />
            </div>
          </div>
        }
      >
        <Profile token={token} workspaceId={workspaceId} />
      </Suspense>
    </>
  );
}
