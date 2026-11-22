import { cache } from 'react';
import { cookies } from 'next/headers';
import { prisma } from '@/lib/prisma';

type JwtPayload = {
  userId?: string;
  role?: string;
};

function decodeJwtPayloadNode(token: string): JwtPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = Buffer.from(base64, 'base64').toString('utf8');
    return JSON.parse(json) as JwtPayload;
  } catch {
    return null;
  }
}

export type SchoolMode = 'principal' | 'teacher';

export type AuthContext = {
  userId: string;
  role: string;
  mode: SchoolMode;
  workspaceId: string;
};

/**
 * Resolves the signed-in school user for the current request.
 *
 * Wrapped in React `cache` so a route-group layout, a nested layout and the page
 * can all call it during one render and share a single database round trip.
 *
 * Mode rules:
 * - teachers/tutors are always in teacher mode;
 * - principals are in principal mode unless they have explicitly switched to
 *   teacher mode (persisted on `User.mode` via PATCH /api/school/profile);
 * - everyone else (org_admin) is treated as principal mode.
 */
export const requireSchoolAuth = cache(async function requireSchoolAuth(): Promise<AuthContext> {
  const token = (await cookies()).get('session_token')?.value;
  if (!token) {
    throw new Error('UNAUTHORIZED');
  }

  const decoded = decodeJwtPayloadNode(token);
  const userId = decoded?.userId;
  if (!userId) {
    throw new Error('UNAUTHORIZED');
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true, mode: true, workspaceId: true, isActive: true },
  });

  if (!user || !user.isActive) {
    throw new Error('UNAUTHORIZED');
  }

  const role = (user.role || decoded?.role || '').toLowerCase();
  const isGlobalAdmin = role === 'org_admin';

  const workspaceId = user.workspaceId;
  if (!workspaceId && !isGlobalAdmin) {
    throw new Error('NO_WORKSPACE');
  }

  let mode: SchoolMode = 'principal';
  if (role === 'teacher' || role === 'tutor') mode = 'teacher';
  else if (role === 'principal' && user.mode === 'teacher') mode = 'teacher';

  if (!isGlobalAdmin && workspaceId) {
    const workspace = await prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { status: true },
    });
    if (workspace && workspace.status === 'SUSPENDED') {
      throw new Error('WORKSPACE_SUSPENDED');
    }
  }

  return { userId: user.id, role, mode, workspaceId: workspaceId || '' };
});

export type UserContext = {
  userId: string;
  role: string;
  name: string;
  email: string;
};

/**
 * Resolves the signed-in user without demanding a workspace.
 *
 * `requireSchoolAuth` throws `NO_WORKSPACE`, which is right for screens inside
 * a workspace but wrong for the onboarding routes, whose whole audience is
 * people who do not have one yet. Using it there made requesting a workspace
 * and asking to join an institution fail for everyone they were built for.
 */
export const requireUser = cache(async function requireUser(): Promise<UserContext> {
  const token = (await cookies()).get('session_token')?.value;
  if (!token) throw new Error('UNAUTHORIZED');

  const userId = decodeJwtPayloadNode(token)?.userId;
  if (!userId) throw new Error('UNAUTHORIZED');

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, role: true, isActive: true },
  });
  if (!user || !user.isActive) throw new Error('UNAUTHORIZED');

  return {
    userId: user.id,
    role: (user.role || '').toLowerCase(),
    name: user.name || '',
    email: (user.email || '').toLowerCase(),
  };
});

export function requirePrincipal(ctx: AuthContext) {
  if (ctx.role !== 'principal') throw new Error('FORBIDDEN');
}

export function requireTeacherOrPrincipal(ctx: AuthContext) {
  const isTeacher = ctx.role === 'teacher' || ctx.role === 'tutor';
  const isPrincipal = ctx.role === 'principal';
  if (!isTeacher && !isPrincipal) throw new Error('FORBIDDEN');
  return { isTeacher, isPrincipal };
}
