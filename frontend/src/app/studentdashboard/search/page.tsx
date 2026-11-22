import { Suspense } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/app/page-header';
import { ListSkeleton } from '@/components/app/states';
import { toErrorInfo } from '@/components/student/error-info';
import { StudentErrorView } from '@/components/student/error-view';
import { SearchBox, SearchResultsInteractive } from '@/components/student/SearchResultsInteractive';
import { getStudentGlobalSearch } from '@/lib/student/data';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

async function Results({ token, workspaceId, query }: { token: string; workspaceId?: string; query: string }) {
  let results: Awaited<ReturnType<typeof getStudentGlobalSearch>> | null = null;
  let failure: unknown = null;
  try {
    results = await getStudentGlobalSearch(token, workspaceId, query);
  } catch (err) {
    failure = err;
  }

  if (!results) return <StudentErrorView {...toErrorInfo(failure)} title="The search didn’t run" />;
  return <SearchResultsInteractive query={query} results={results} />;
}

export default async function StudentSearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const cookieStore = await cookies();
  const token = cookieStore.get('session_token')?.value;
  const workspaceId = cookieStore.get('workspace_id')?.value;

  if (!token) redirect('/signin');

  const params = await searchParams;
  const query = (params.q ?? '').trim();

  return (
    <>
      <PageHeader title="Search" description="Everything your classes can see, in one place." />
      <SearchBox initialQuery={query} />
      <Suspense
        key={query}
        fallback={
          <div className="rounded-xl border bg-card">
            <ListSkeleton rows={4} />
          </div>
        }
      >
        <Results token={token} workspaceId={workspaceId} query={query} />
      </Suspense>
    </>
  );
}
