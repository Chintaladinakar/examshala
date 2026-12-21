import { cache } from 'react';
import { cookies } from 'next/headers';
import { prisma } from '@/lib/prisma';

export type OnboardingSession = {
  userId: string;
  name: string;
  email: string;
  /** Lower-cased account role: student | tutor | teacher | principal | org_admin. */
  role: string;
  /** Null for the people these screens exist for: they have no workspace yet. */
  workspaceId: string | null;
};

type JwtPayload = { userId?: string };

function decodeJwtPayload(token: string): JwtPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(Buffer.from(base64, 'base64').toString('utf8')) as JwtPayload;
  } catch {
    return null;
  }
}

/**
 * Resolves the signed-in account for the onboarding screens.
 *
 * `requireSchoolAuth` cannot be used here: it throws `NO_WORKSPACE` for exactly
 * the people these screens serve — someone who has signed up but does not
 * belong to a workspace yet. The cookie itself is only ever written by
 * POST /api/auth/session, which verifies the token's HS256 signature first.
 *
 * Wrapped in React `cache` so the layout and the page share one query.
 */
export const readOnboardingSession = cache(async function readOnboardingSession(): Promise<OnboardingSession | null> {
  const token = (await cookies()).get('session_token')?.value;
  if (!token) return null;

  const userId = decodeJwtPayload(token)?.userId;
  if (!userId) return null;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, role: true, workspaceId: true, isActive: true },
  });
  if (!user || !user.isActive) return null;

  return {
    userId: user.id,
    name: user.name ?? '',
    email: user.email ?? '',
    role: (user.role ?? '').toLowerCase(),
    workspaceId: user.workspaceId ?? null,
  };
});
