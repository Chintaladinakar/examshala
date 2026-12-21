import { redirect } from 'next/navigation';
import { OnboardingFrame } from '@/components/onboarding/onboarding-frame';
import { readOnboardingSession } from '@/components/onboarding/session';

export const dynamic = 'force-dynamic';

/**
 * Wraps the workspace onboarding screens. Everything here is for a signed-in
 * account, so the layout is the gate: no session, no screen.
 */
export default async function OnboardingLayout({ children }: { children: React.ReactNode }) {
  const session = await readOnboardingSession();
  if (!session) redirect('/signin?error=unauthorized');

  return <OnboardingFrame session={session}>{children}</OnboardingFrame>;
}
