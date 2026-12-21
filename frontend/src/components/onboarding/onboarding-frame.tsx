'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { Brand } from '@/components/shell/brand';
import { ThemeToggle } from '@/components/shell/theme-toggle';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { signOutEverywhere } from '@/lib/client-auth';
import type { OnboardingSession } from './session';

const SessionContext = React.createContext<OnboardingSession | null>(null);

/** The signed-in account, for the screens rendered inside the onboarding frame. */
export function useOnboardingSession(): OnboardingSession {
  const value = React.useContext(SessionContext);
  if (!value) throw new Error('useOnboardingSession must be used inside the onboarding layout');
  return value;
}

/**
 * The quiet frame around every "you have no workspace yet" screen: brand,
 * theme, a way out, and one narrow column of content.
 */
export function OnboardingFrame({
  session,
  children,
}: {
  session: OnboardingSession;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [signingOut, setSigningOut] = React.useState(false);

  async function signOut() {
    setSigningOut(true);
    const next = await signOutEverywhere();
    router.push(next);
  }

  return (
    <SessionContext.Provider value={session}>
      <div className="flex min-h-dvh flex-col">
        <header className="flex items-center justify-between gap-2 border-b px-4 py-3 sm:px-6">
          <Brand href="/" />
          <div className="flex items-center gap-0.5">
            <ThemeToggle />
            <Button variant="ghost" onClick={signOut} disabled={signingOut}>
              {signingOut ? <Spinner /> : <LogOut />}
              Sign out
            </Button>
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 py-10 sm:px-6 sm:py-14">
          {children}
        </main>

        <footer className="px-4 py-6 sm:px-6">
          <p className="mx-auto flex max-w-xl flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span>Signed in as</span>
            <span className="min-w-0 truncate font-medium text-foreground">{session.email}</span>
          </p>
        </footer>
      </div>
    </SessionContext.Provider>
  );
}
