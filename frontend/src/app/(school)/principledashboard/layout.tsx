import { redirect } from 'next/navigation';
import { requireSchoolAuth } from '@/lib/school/authz';

/** Principal home. Teachers, and principals currently in teaching mode, go to the teacher home. */
export default async function PrincipalDashboardLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireSchoolAuth().catch(() => null);
  if (!ctx) redirect('/signin?error=unauthorized');
  if (ctx.role !== 'principal' || ctx.mode === 'teacher') redirect('/tutordashboard');
  return <>{children}</>;
}
