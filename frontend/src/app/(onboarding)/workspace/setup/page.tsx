import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { WorkspaceSetup } from '@/components/onboarding/workspace-setup';
import { readOnboardingSession } from '@/components/onboarding/session';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Set up your workspace' };

/**
 * First run after a workspace request is approved. Reached from the request
 * status screen; principals can come back to it at any time.
 */
export default async function WorkspaceSetupPage() {
  const session = await readOnboardingSession();
  if (!session) redirect('/signin?error=unauthorized');
  if (session.role === 'org_admin') redirect('/admin');
  // A workspace has to exist before it can be set up.
  if (!session.workspaceId) redirect('/workspace/onboarding');

  return <WorkspaceSetup />;
}
