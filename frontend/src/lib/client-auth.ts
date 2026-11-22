'use client';

/**
 * Ends the current session everywhere the client keeps it, then returns the
 * URL the caller should navigate to. The `logout=1` flag tells the proxy
 * middleware not to bounce a still-cached cookie back to a dashboard.
 */
export async function signOutEverywhere(): Promise<string> {
  try {
    await fetch('/api/auth/session', { method: 'DELETE' });
  } catch {
    // Network failure: the cookie may linger, but the redirect still lands on sign-in.
  }
  try {
    localStorage.removeItem('token');
  } catch {
    // Storage may be unavailable (private mode); nothing to do.
  }
  return '/signin?logout=1';
}

export function initialsFor(name: string | null | undefined, fallback = 'U'): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return fallback;
  return parts
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');
}

export function roleLabel(role: string | null | undefined, mode?: string | null): string {
  switch ((role ?? '').toLowerCase()) {
    case 'principal':
      return mode === 'teacher' ? 'Principal · teaching' : 'Principal';
    case 'teacher':
    case 'tutor':
      return 'Teacher';
    case 'student':
      return 'Student';
    case 'parent':
      return 'Parent';
    case 'org_admin':
      return 'Platform admin';
    default:
      return role ? role.replace(/_/g, ' ') : 'Member';
  }
}
