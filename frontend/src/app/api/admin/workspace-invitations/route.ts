import { prisma } from '@/lib/prisma';
import { requireSchoolAuth } from '@/lib/school/authz';
import { jsonOk, jsonError, mapAuthzError } from '@/lib/school/http';

const EXPIRY_DAYS = 7;

/**
 * Every row of the shared `Invite` table, across all workspaces.
 *
 * Two flows write to it: a platform administrator inviting someone
 * (`status: PENDING`, see POST /api/admin/invites on the backend) and a signed-in
 * user asking to join a workspace with its join code (`status: PENDING_APPROVAL`,
 * see /api/principal/join-request), which the workspace's principal reviews.
 */
export async function GET() {
  try {
    const ctx = await requireSchoolAuth();
    if (ctx.role !== 'org_admin') {
      return jsonError('FORBIDDEN', 'Only platform administrators can access this resource.', 403);
    }

    const invites = await prisma.invite.findMany({ orderBy: { createdAt: 'desc' } });

    const workspaceIds = Array.from(
      new Set(invites.map((i) => i.workspaceId).filter((id: unknown): id is string => Boolean(id)))
    );
    const emails = Array.from(new Set(invites.map((i) => i.email).filter(Boolean)));

    const [workspaces, users] = await Promise.all([
      workspaceIds.length
        ? prisma.workspace.findMany({ where: { id: { in: workspaceIds } }, select: { id: true, name: true } })
        : Promise.resolve([] as { id: string; name: string }[]),
      emails.length
        ? prisma.user.findMany({
            where: { email: { in: emails } },
            select: { email: true, name: true, id: true, status: true },
          })
        : Promise.resolve([] as { email: string; name: string; id: string; status: string }[]),
    ]);

    const workspaceById = new Map(workspaces.map((w: { id: string; name: string }) => [w.id, w.name]));
    const userByEmail = new Map(users.map((u: { email: string }) => [u.email, u]));

    const now = Date.now();

    const data = invites.map((inv) => {
      const user = userByEmail.get(inv.email) as { id: string; name: string; status: string } | undefined;

      // Only an unanswered platform invitation can go stale; an admission request
      // waits for a principal and never expires on its own.
      let status: string = inv.status || 'PENDING';
      if (status === 'PENDING') {
        const ageDays = (now - new Date(inv.createdAt).getTime()) / (1000 * 60 * 60 * 24);
        if (ageDays > EXPIRY_DAYS) status = 'EXPIRED';
      }

      return {
        id: inv.id,
        email: inv.email,
        // The name of the account behind the email, when one exists.
        name: user?.name ?? null,
        userId: user?.id ?? null,
        accountStatus: user?.status ?? null,
        role: inv.role ?? null,
        workspaceId: inv.workspaceId ?? null,
        workspaceName: inv.workspaceId ? (workspaceById.get(inv.workspaceId) ?? null) : null,
        status,
        rawStatus: inv.status || 'PENDING',
        createdAt: inv.createdAt,
      };
    });

    return jsonOk(data);
  } catch (err) {
    return mapAuthzError(err);
  }
}
