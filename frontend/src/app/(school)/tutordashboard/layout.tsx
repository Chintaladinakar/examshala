import { redirect } from 'next/navigation';
import { requireSchoolAuth } from '@/lib/school/authz';

/** Teacher home. Principals in principal mode go to the principal home. */
export default async function TutorDashboardLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireSchoolAuth().catch(() => null);
  if (!ctx) redirect('/signin?error=unauthorized');
  if (ctx.mode !== 'teacher') redirect('/principledashboard');
  return <>{children}</>;
}
