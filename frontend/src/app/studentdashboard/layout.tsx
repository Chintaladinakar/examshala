import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { StudentShell } from '@/components/shell/student-shell';
import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/school/authz';
import { getStudentDashboardCached } from '@/lib/student/data';

export const dynamic = 'force-dynamic';

export default async function StudentDashboardLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const token = cookieStore.get('session_token')?.value;
  const workspaceCookie = cookieStore.get('workspace_id')?.value;

  if (!token) redirect('/signin');

  // A student who belongs to no workspace cannot load any of these screens:
  // every request answers 400, which arrives as a wall of broken panels. Send
  // them to onboarding instead, the same way the school layout does.
  const viewer = await requireUser().catch(() => null);
  if (!viewer) redirect('/signin?error=unauthorized');
  const membershipCount = await prisma.workspaceMembership.count({ where: { userId: viewer.userId } });
  if (membershipCount === 0) {
    const self = await prisma.user.findUnique({
      where: { id: viewer.userId },
      select: { workspaceId: true },
    });
    if (!self?.workspaceId) redirect('/workspace/onboarding');
  }

  const data = await getStudentDashboardCached(token, workspaceCookie);
  const workspaces = (data.workspaces ?? []).filter((w) => w && w.id && w.name);
  const activeId = data.activeWorkspaceId || workspaceCookie || workspaces[0]?.id || null;
  const active = workspaces.find((w) => w.id === activeId) ?? null;

  return (
    <StudentShell
      initial={{
        name: data.profile?.name ?? 'Student',
        email: data.profile?.email ?? null,
        workspace: active ?? (data.workspaceName ? { id: activeId ?? 'current', name: data.workspaceName } : null),
        workspaces,
      }}
    >
      {children}
    </StudentShell>
  );
}
