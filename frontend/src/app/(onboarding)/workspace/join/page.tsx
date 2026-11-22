import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { JoinWorkspaceForm } from '@/components/onboarding/join-workspace-form';
import { readOnboardingSession } from '@/components/onboarding/session';
import { getDashboardPathForRole } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Join an institution' };

export default async function WorkspaceJoinPage() {
  const session = await readOnboardingSession();
  if (!session) redirect('/signin?error=unauthorized');
  if (session.role === 'org_admin') redirect('/admin');
  // Already in a workspace: switching institutions happens inside the app.
  if (session.workspaceId) redirect(getDashboardPathForRole(session.role));

  return <JoinWorkspaceForm />;
}
