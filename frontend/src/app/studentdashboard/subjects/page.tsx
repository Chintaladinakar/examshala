import { Suspense } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/app/page-header';
import { ListSkeleton } from '@/components/app/states';
import { toErrorInfo } from '@/components/student/error-info';
import { StudentErrorView } from '@/components/student/error-view';
import { SubjectsInteractive } from '@/components/student/SubjectsInteractive';
import { getStudentSubjects } from '@/lib/student/data';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

async function Subjects({ token, workspaceId }: { token: string; workspaceId?: string }) {
  let subjects: Awaited<ReturnType<typeof getStudentSubjects>> | null = null;
  let failure: unknown = null;
  try {
    subjects = await getStudentSubjects(token, workspaceId);
  } catch (err) {
    failure = err;
  }

  if (!subjects) return <StudentErrorView {...toErrorInfo(failure)} title="Subjects didn’t load" />;
  return <SubjectsInteractive subjects={subjects} />;
}

export default async function StudentSubjectsPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get('session_token')?.value;
  const workspaceId = cookieStore.get('workspace_id')?.value;

  if (!token) redirect('/signin');

  return (
    <>
      <PageHeader title="Subjects" description="What your class studies, and who teaches it." />
      <Suspense
        fallback={
          <div className="rounded-xl border bg-card">
            <ListSkeleton rows={5} />
          </div>
        }
      >
        <Subjects token={token} workspaceId={workspaceId} />
      </Suspense>
    </>
  );
}
