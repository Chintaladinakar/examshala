'use client';

import React, { createContext, useContext, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useUserStore, type UserProfile } from '@/store/useUserStore';

type UserContextType = {
  user: UserProfile | null;
  loading: boolean;
  setUser: (user: UserProfile | null) => void;
  loadProfile: () => Promise<void>;
  switchWorkspace: (workspaceId: string) => Promise<void>;
};

const UserContext = createContext<UserContextType | undefined>(undefined);

/**
 * Routes where the profile endpoint cannot succeed, so asking is only a wasted
 * request and a console error for anyone with the dev tools open.
 *
 * Two groups. A signed-out visitor on the landing or auth pages has no session
 * at all. Someone in the onboarding flow is signed in but has no workspace yet,
 * which is exactly the case the profile endpoint rejects; those screens read
 * their own session instead.
 */
const NO_PROFILE_PREFIXES = [
  '/signin',
  '/signup',
  '/forgot-password',
  '/reset-password',
  '/reset-password-with-token',
  '/coming-soon',
  '/workspace',
];

function skipsProfile(pathname: string): boolean {
  if (pathname === '/') return true;
  return NO_PROFILE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export function UserProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const user = useUserStore((s) => s.user);
  const loading = useUserStore((s) => s.loading);
  const setUser = useUserStore((s) => s.setUser);
  const loadProfile = useUserStore((s) => s.loadProfile);
  const switchWorkspace = useUserStore((s) => s.switchWorkspace);
  const markSignedOut = useUserStore((s) => s.markSignedOut);

  useEffect(() => {
    if (skipsProfile(pathname)) {
      markSignedOut();
      return;
    }
    loadProfile().catch(() => undefined);
  }, [pathname, loadProfile, markSignedOut]);

  return (
    <UserContext.Provider value={{ user, loading, setUser, loadProfile, switchWorkspace }}>
      {children}
    </UserContext.Provider>
  );
}

export function useUser() {
  const ctx = useContext(UserContext);
  if (!ctx) throw new Error('useUser must be used within a UserProvider');
  return ctx;
}
