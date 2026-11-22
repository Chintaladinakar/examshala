import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { WorkspaceRequestForm } from '@/components/onboarding/workspace-request-form';
import { readOnboardingSession } from '@/components/onboarding/session';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Start an institution' };

/**
 * Asking for a workspace. /workspace/create redirects here so there is one
 * form behind both URLs. Open to any signed-in account: approving the request
 * is what turns the requester into a principal.
 */
export default async function WorkspaceRequestPage() {
  const session = await readOnboardingSession();
  if (!session) redirect('/signin?error=unauthorized');
  if (session.role === 'org_admin') redirect('/admin');

  return <WorkspaceRequestForm />;
}
