import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import ResultsDashboard from '@/components/student/ResultsDashboard';

export const dynamic = 'force-dynamic';

export default async function ResultsPage() {
  const token = (await cookies()).get('session_token')?.value;
  if (!token) redirect('/signin');

  // The list itself loads from `/api/results`, which scopes every row to the
  // signed-in student.
  return <ResultsDashboard />;
}
