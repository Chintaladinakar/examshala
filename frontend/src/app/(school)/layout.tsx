import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { requireSchoolAuth, type AuthContext } from '@/lib/school/authz';
import { getDashboardPathForRole } from '@/lib/auth';
import { SchoolShell } from '@/components/shell/school-shell';

export const dynamic = 'force-dynamic';

/**
 * Every principal and teacher screen renders inside this layout. It is the
 * server-side gate for routes the edge proxy does not cover (for example
 * /principal/*, /assignments, /messages), so a signed-out visitor or a user of
 * another role never sees these screens.
 */
export default async function SchoolLayout({ children }: { children: React.ReactNode }) {
  let ctx: AuthContext | null = null;
  let failure: string | null = null;
  try {
    ctx = await requireSchoolAuth();
  } catch (err) {
    failure = err instanceof Error ? err.message : 'UNAUTHORIZED';
  }

  if (!ctx) {
    if (failure === 'NO_WORKSPACE') redirect('/workspace/onboarding');
    if (failure === 'WORKSPACE_SUSPENDED') redirect('/signin?error=suspended');
    redirect('/signin?error=unauthorized');
  }

  const role = ctx.role;
  if (role !== 'principal' && role !== 'teacher' && role !== 'tutor') {
    redirect(getDashboardPathForRole(role));
  }

  const [user, workspace, memberships] = await Promise.all([
    prisma.user.findUnique({ where: { id: ctx.userId }, select: { name: true, email: true } }),
    ctx.workspaceId
      ? prisma.workspace.findUnique({ where: { id: ctx.workspaceId }, select: { id: true, name: true } })
      : Promise.resolve(null),
    prisma.workspaceMembership.findMany({
      where: { userId: ctx.userId },
      select: { role: true, Workspace: { select: { id: true, name: true } } },
    }),
  ]);

  return (
    <SchoolShell
      initial={{
        name: user?.name ?? '',
        email: user?.email ?? '',
        role: role === 'tutor' ? 'teacher' : role,
        mode: ctx.mode,
        workspace: workspace ? { id: workspace.id, name: workspace.name } : null,
        workspaces: memberships.map((m) => ({ id: m.Workspace.id, name: m.Workspace.name, role: m.role })),
      }}
    >
      {children}
    </SchoolShell>
  );
}
