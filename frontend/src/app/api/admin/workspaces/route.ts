import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSchoolAuth } from '@/lib/school/authz';
import { jsonOk, jsonError, mapAuthzError } from '@/lib/school/http';

const TEACHING_ROLES = ['tutor', 'teacher'];

/** The application payload submitted with a workspace request, stored in `createdBy`. */
function requestMetadata(createdBy: string | null): Record<string, unknown> {
  if (!createdBy || !createdBy.startsWith('JSON_REQ:')) return {};
  try {
    return JSON.parse(createdBy.replace('JSON_REQ:', '')) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireSchoolAuth();
    if (ctx.role !== 'org_admin') {
      return jsonError('FORBIDDEN', 'Only platform administrators can access this resource.', 403);
    }

    const { searchParams } = new URL(req.url);
    const workspaceId = searchParams.get('id');

    /* ------------------------------------------------------------------ */
    /* One workspace, with its real counts and recent activity             */
    /* ------------------------------------------------------------------ */
    if (workspaceId) {
      const workspace = await prisma.workspace.findUnique({ where: { id: workspaceId } });
      if (!workspace) {
        return jsonError('NOT_FOUND', 'Workspace not found.', 404);
      }

      const meta = requestMetadata(workspace.createdBy);

      const [principal, memberships, classesCount, subjectsCount, examsCount, assignmentsCount, recentLogs] =
        await Promise.all([
          workspace.principalId
            ? prisma.user.findUnique({
                where: { id: workspace.principalId },
                select: { id: true, name: true, email: true },
              })
            : Promise.resolve(null),
          prisma.workspaceMembership.findMany({ where: { workspaceId }, select: { role: true } }),
          prisma.class.count({ where: { workspaceId } }),
          prisma.subject.count({ where: { workspaceId } }),
          prisma.exam.count({ where: { workspaceId } }),
          prisma.assignment.count({ where: { Class: { workspaceId } } }),
          prisma.schoolLog.findMany({
            where: { User: { workspaceId } },
            include: { User: { select: { name: true } } },
            orderBy: { timestamp: 'desc' },
            take: 10,
          }),
        ]);

      const roles = memberships.map((m: { role: string }) => (m.role || '').toLowerCase());

      return jsonOk({
        id: workspace.id,
        name: workspace.name,
        // Join code only exists once a workspace request has been approved.
        code: meta.code ?? null,
        createdAt: workspace.createdAt,
        status: workspace.status || 'ACTIVE',
        principalId: workspace.principalId,
        principalName: principal?.name ?? meta.contactName ?? null,
        principalEmail: principal?.email ?? meta.email ?? null,
        principalPhone: meta.phone ?? null,
        institutionType: workspace.institutionType ?? meta.institutionType ?? null,
        city: meta.city ?? null,
        state: meta.state ?? null,
        stats: {
          members: memberships.length,
          teachers: roles.filter((r: string) => TEACHING_ROLES.includes(r)).length,
          students: roles.filter((r: string) => r === 'student').length,
          classes: classesCount,
          subjects: subjectsCount,
          exams: examsCount,
          assignments: assignmentsCount,
        },
        activity: recentLogs.map((l) => ({
          id: l.id,
          action: l.actionType,
          user: l.User?.name || 'System',
          timestamp: l.timestamp,
        })),
      });
    }

    /* ------------------------------------------------------------------ */
    /* Every live workspace (a pending request is not one yet)             */
    /* ------------------------------------------------------------------ */
    const workspaces = await prisma.workspace.findMany({
      where: { status: { in: ['ACTIVE', 'SUSPENDED'] } },
      orderBy: { createdAt: 'desc' },
    });

    const ids = workspaces.map((w: { id: string }) => w.id);
    const principalIds = workspaces
      .map((w: { principalId: string | null }) => w.principalId)
      .filter((id: string | null): id is string => Boolean(id));

    const [principals, memberships] = await Promise.all([
      principalIds.length
        ? prisma.user.findMany({ where: { id: { in: principalIds } }, select: { id: true, name: true, email: true } })
        : Promise.resolve([] as { id: string; name: string; email: string }[]),
      ids.length
        ? prisma.workspaceMembership.findMany({
            where: { workspaceId: { in: ids } },
            select: { workspaceId: true, role: true },
          })
        : Promise.resolve([] as { workspaceId: string; role: string }[]),
    ]);

    const principalById = new Map(principals.map((p: { id: string; name: string; email: string }) => [p.id, p]));
    const counts = new Map<string, { teachers: number; students: number; members: number }>();
    for (const m of memberships as { workspaceId: string; role: string }[]) {
      const entry = counts.get(m.workspaceId) ?? { teachers: 0, students: 0, members: 0 };
      const role = (m.role || '').toLowerCase();
      entry.members += 1;
      if (TEACHING_ROLES.includes(role)) entry.teachers += 1;
      if (role === 'student') entry.students += 1;
      counts.set(m.workspaceId, entry);
    }

    const data = workspaces.map((w) => {
      const meta = requestMetadata(w.createdBy);
      const principal = w.principalId ? principalById.get(w.principalId) : null;
      const entry = counts.get(w.id) ?? { teachers: 0, students: 0, members: 0 };
      return {
        id: w.id,
        name: w.name,
        // Null, not "Not Assigned": the UI decides how to say it.
        principal: principal?.name ?? meta.contactName ?? null,
        principalEmail: principal?.email ?? meta.email ?? null,
        teachersCount: entry.teachers,
        studentsCount: entry.students,
        memberCount: entry.members,
        createdAt: w.createdAt,
        status: w.status || 'ACTIVE',
      };
    });

    return jsonOk(data);
  } catch (err) {
    return mapAuthzError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const ctx = await requireSchoolAuth();
    if (ctx.role !== 'org_admin') {
      return jsonError('FORBIDDEN', 'Only platform administrators can perform this action.', 403);
    }

    const body = (await req.json()) as { workspaceId?: string; action?: 'suspend' | 'activate' };
    const { workspaceId, action } = body;

    if (!workspaceId) return jsonError('BAD_REQUEST', 'workspaceId is required.');
    if (action !== 'suspend' && action !== 'activate') {
      return jsonError('BAD_REQUEST', 'action must be "suspend" or "activate".');
    }

    const workspace = await prisma.workspace.findUnique({ where: { id: workspaceId } });
    if (!workspace) return jsonError('NOT_FOUND', 'Workspace not found.', 404);

    const current = workspace.status || 'ACTIVE';
    if (current !== 'ACTIVE' && current !== 'SUSPENDED') {
      return jsonError('BAD_REQUEST', 'This workspace request has not been approved yet.');
    }

    const newStatus = action === 'suspend' ? 'SUSPENDED' : 'ACTIVE';
    if (current === newStatus) {
      return jsonOk({ status: newStatus, unchanged: true });
    }

    // `workspace_${action}ed` produced "workspace_activateed" for the activate
    // branch, which the workspace detail sheet rendered to the reader as
    // "Workspace activateed". Spelled out instead.
    const actionCode = action === 'suspend' ? 'workspace_suspended' : 'workspace_reactivated';

    // The status change, its audit entry and the principal's notification belong
    // together: a half-applied suspension would lock people out with no record.
    await prisma.$transaction([
      prisma.workspace.update({ where: { id: workspaceId }, data: { status: newStatus } }),
      prisma.schoolLog.create({
        data: {
          actionType: actionCode,
          entityId: workspaceId,
          role: ctx.role,
          userId: ctx.userId,
        },
      }),
      // `SchoolLog` is that workspace's own feed. /admin/logs reads `Log`, where every
      // Express admin action is recorded, so suspending an institution — which signs
      // every one of its members out — was invisible to the platform audit log.
      prisma.log.create({
        data: {
          userId: ctx.userId,
          action: action === 'suspend' ? 'WORKSPACE_SUSPENDED' : 'WORKSPACE_REACTIVATED',
          entity: 'WORKSPACE',
          entityId: workspaceId,
          metadata: { name: workspace.name, from: current, to: newStatus },
        },
      }),
      ...(workspace.principalId
        ? [
            prisma.notification.create({
              data: {
                userId: workspace.principalId,
                workspaceId,
                type: actionCode,
                title: action === 'suspend' ? 'Workspace suspended' : 'Workspace reactivated',
                message:
                  action === 'suspend'
                    ? `Your workspace "${workspace.name}" has been suspended by a platform administrator. Members cannot sign in to it until it is reactivated.`
                    : `Your workspace "${workspace.name}" has been reactivated. Members can sign in again.`,
                isRead: false,
              },
            }),
          ]
        : []),
    ]);

    return jsonOk({ status: newStatus });
  } catch (err) {
    return mapAuthzError(err);
  }
}
