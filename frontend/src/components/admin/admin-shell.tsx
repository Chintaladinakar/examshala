'use client';

import * as React from 'react';
import { AppShell } from '@/components/shell/app-shell';
import { roleLabel } from '@/lib/client-auth';
import { adminNav } from '@/lib/navigation';

/**
 * The chrome around every platform-admin screen.
 *
 * The identity comes from the layout's server-side check, so there is no second
 * profile request and no fallback name. The previous version fetched
 * `/api/admin/profile` from the browser and, on failure, showed "Administrator ·
 * Platform admin" — which meant anyone who reached these routes was told they
 * were a platform administrator whether or not the server agreed.
 */
export function AdminShell({
  name,
  email,
  role,
  children,
}: {
  name: string;
  email: string;
  role: string;
  children: React.ReactNode;
}) {
  return (
    <AppShell
      homeHref="/admin"
      nav={adminNav}
      user={{ name, email: email || null, roleLabel: roleLabel(role) }}
    >
      {children}
    </AppShell>
  );
}
