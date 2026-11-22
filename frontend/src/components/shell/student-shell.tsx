'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/shell/app-shell';
import { studentMobileNav, studentNav } from '@/lib/navigation';

export type StudentShellInitial = {
  name: string;
  email?: string | null;
  workspace: { id: string; name: string } | null;
  workspaces: { id: string; name: string }[];
};

/**
 * Shell for students. Workspace choice is a cookie the backend reads through
 * the `x-workspace-id` header, so switching only needs a refresh.
 */
export function StudentShell({ initial, children }: { initial: StudentShellInitial; children: React.ReactNode }) {
  const router = useRouter();

  function onSwitchWorkspace(id: string) {
    document.cookie = `workspace_id=${encodeURIComponent(id)}; path=/; max-age=31536000; SameSite=Lax`;
    router.refresh();
  }

  return (
    <AppShell
      homeHref="/studentdashboard"
      nav={studentNav}
      mobileNav={studentMobileNav}
      user={{ name: initial.name || 'Student', email: initial.email, roleLabel: 'Student' }}
      workspace={{ current: initial.workspace, all: initial.workspaces, onSwitch: onSwitchWorkspace }}
      profileHref="/studentdashboard/profile"
      settingsHref="/studentdashboard/settings"
      search={{
        placeholder: 'Search exams, subjects, people',
        onSubmit: (q) => router.push(`/studentdashboard/search?q=${encodeURIComponent(q)}`),
      }}
    >
      {children}
    </AppShell>
  );
}
