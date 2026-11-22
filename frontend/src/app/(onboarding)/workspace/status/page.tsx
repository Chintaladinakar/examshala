import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { WorkspaceRequestStatus } from '@/components/onboarding/workspace-request-status';
import { readOnboardingSession } from '@/components/onboarding/session';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Your workspace request' };

/**
 * Where a workspace request stands. /workspace/request-status redirects here.
 */
export default async function WorkspaceStatusPage() {
  const session = await readOnboardingSession();
  if (!session) redirect('/signin?error=unauthorized');
  if (session.role === 'org_admin') redirect('/admin');

  return <WorkspaceRequestStatus />;
}
