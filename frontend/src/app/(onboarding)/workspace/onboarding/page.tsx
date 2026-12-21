import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { OnboardingChoices } from '@/components/onboarding/onboarding-choices';
import { readOnboardingSession } from '@/components/onboarding/session';
import { getDashboardPathForRole } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Join or start an institution' };

/**
 * The fork for an account with no workspace. The (school) layout sends every
 * principal and teacher without one here, so anyone who already belongs to a
 * workspace is sent straight back to their dashboard.
 */
export default async function WorkspaceOnboardingPage() {
  const session = await readOnboardingSession();
  if (!session) redirect('/signin?error=unauthorized');
  if (session.role === 'org_admin') redirect('/admin');
  if (session.workspaceId) redirect(getDashboardPathForRole(session.role));

  return <OnboardingChoices />;
}
