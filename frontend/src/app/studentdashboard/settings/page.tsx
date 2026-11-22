import { Suspense } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/app/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { toErrorInfo } from '@/components/student/error-info';
import { StudentErrorView } from '@/components/student/error-view';
import SettingsController from '@/components/student/SettingsController';
import { getStudentSettings } from '@/lib/student/data';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

async function Settings({ token, workspaceId }: { token: string; workspaceId?: string }) {
  let settings: Awaited<ReturnType<typeof getStudentSettings>> | null = null;
  let failure: unknown = null;
  try {
    settings = await getStudentSettings(token, workspaceId);
  } catch (err) {
    failure = err;
  }

  if (!settings) return <StudentErrorView {...toErrorInfo(failure)} title="Settings didn’t load" />;
  return <SettingsController initialSettings={settings} />;
}

export default async function StudentSettingsPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get('session_token')?.value;
  const workspaceId = cookieStore.get('workspace_id')?.value;

  if (!token) redirect('/signin');

  return (
    <>
      <PageHeader title="Settings" description="How EDUsphere looks, what it tells you about, and your password." />
      <Suspense
        fallback={
          <div className="space-y-6">
            {[0, 1, 2].map((i) => (
              <div key={i} className="space-y-3 rounded-xl border bg-card p-4 md:p-5">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-8 w-full max-w-md" />
              </div>
            ))}
          </div>
        }
      >
        <Settings token={token} workspaceId={workspaceId} />
      </Suspense>
    </>
  );
}
