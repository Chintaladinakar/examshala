'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { AppShell } from '@/components/shell/app-shell';
import { useUser } from '@/context/UserContext';
import { useUserStore } from '@/store/useUserStore';
import { api } from '@/lib/api';
import { roleLabel } from '@/lib/client-auth';
import { getUserFriendlyErrorMessage } from '@/lib/error-handler';
import { schoolNav, type SchoolMode } from '@/lib/navigation';

export type SchoolShellInitial = {
  name: string;
  email: string;
  role: string;
  mode: SchoolMode;
  workspace: { id: string; name: string } | null;
  workspaces: { id: string; name: string; role: string }[];
};

function homeFor(role: string, mode: SchoolMode) {
  return role === 'principal' && mode === 'principal' ? '/principledashboard' : '/tutordashboard';
}

export type SchoolContextValue = {
  /** 'principal' | 'teacher' (tutor is normalised to teacher). */
  role: string;
  mode: SchoolMode;
  isPrincipal: boolean;
  /** Principal acting with principal capabilities (not teaching mode). */
  principalMode: boolean;
  /** Teacher, or principal in teaching mode. */
  teachingMode: boolean;
  name: string;
  email: string;
  workspace: { id: string; name: string } | null;
  homeHref: string;
};

const SchoolContext = React.createContext<SchoolContextValue | null>(null);

/** Role, mode and workspace for any screen inside the (school) route group. */
export function useSchool(): SchoolContextValue {
  const ctx = React.useContext(SchoolContext);
  if (!ctx) throw new Error('useSchool must be used inside the (school) layout');
  return ctx;
}

/**
 * Shell for principals and teachers. Receives the signed-in user from the
 * (school) server layout so the sidebar renders complete on first paint.
 */
export function SchoolShell({ initial, children }: { initial: SchoolShellInitial; children: React.ReactNode }) {
  const router = useRouter();
  const { switchWorkspace, loadProfile } = useUser();
  const [mode, setMode] = React.useState<SchoolMode>(initial.mode);

  // Keep local mode in sync if the server layout re-renders with a new value.
  React.useEffect(() => setMode(initial.mode), [initial.mode]);

  const role = initial.role;
  const isPrincipal = role === 'principal';
  const principalMode = isPrincipal && mode === 'principal';

  async function onSwitchMode(next: SchoolMode) {
    try {
      await api.patch('/api/school/profile', { mode: next });
      setMode(next);
      await loadProfile();
      router.push(homeFor(role, next));
      router.refresh();
      toast.success(next === 'teacher' ? 'Switched to teaching' : 'Back in principal view');
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: 'update' }));
    }
  }

  async function onSwitchWorkspace(id: string) {
    try {
      await switchWorkspace(id);
      const next = useUserStore.getState().user;
      const nextRole = (next?.role ?? role).toLowerCase();
      const nextMode: SchoolMode = nextRole === 'teacher' || nextRole === 'tutor' ? 'teacher' : 'principal';
      // A full navigation refreshes the session cookie and every server layout at once.
      window.location.assign(homeFor(nextRole, nextMode));
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: 'update' }));
    }
  }

  const contextValue = React.useMemo<SchoolContextValue>(
    () => ({
      role,
      mode,
      isPrincipal,
      principalMode,
      teachingMode: !principalMode,
      name: initial.name,
      email: initial.email,
      workspace: initial.workspace,
      homeHref: homeFor(role, mode),
    }),
    [role, mode, isPrincipal, principalMode, initial.name, initial.email, initial.workspace]
  );

  return (
    <SchoolContext.Provider value={contextValue}>
    <AppShell
      homeHref={homeFor(role, mode)}
      nav={schoolNav(role, mode)}
      user={{ name: initial.name || 'Account', email: initial.email, roleLabel: roleLabel(role, mode) }}
      workspace={{
        current: initial.workspace,
        all: initial.workspaces,
        onSwitch: onSwitchWorkspace,
      }}
      modeSwitch={isPrincipal ? { mode, onSwitch: onSwitchMode } : undefined}
      profileHref="/profile"
      settingsHref={principalMode ? '/principal/settings' : '/settings'}
    >
      {children}
    </AppShell>
    </SchoolContext.Provider>
  );
}
