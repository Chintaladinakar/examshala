import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSchoolAuth } from '@/lib/school/authz';
import { jsonOk, jsonError, mapAuthzError } from '@/lib/school/http';

/** The application payload submitted with a workspace request, stored in `createdBy`. */
function requestMetadata(createdBy: string | null): Record<string, unknown> {
  if (!createdBy || !createdBy.startsWith('JSON_REQ:')) return {};
  try {
    return JSON.parse(createdBy.replace('JSON_REQ:', '')) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function nullIfBlank(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

export async function GET() {
  try {
    const ctx = await requireSchoolAuth();
    if (ctx.role !== 'org_admin') {
      return jsonError('FORBIDDEN', 'Only platform administrators can access this resource.', 403);
    }

    const workspaces = await prisma.workspace.findMany({
      where: { status: { in: ['PENDING', 'REJECTED'] } },
      orderBy: { createdAt: 'desc' },
    });

    const requesterIds = Array.from(
      new Set(
        workspaces
          .map((w) => requestMetadata(w.createdBy).requesterId)
          .filter((id: unknown): id is string => typeof id === 'string' && id.length > 0)
      )
    );

    const requesters = requesterIds.length
      ? await prisma.user.findMany({
          where: { id: { in: requesterIds } },
          select: { id: true, name: true, email: true, role: true },
        })
      : [];
    const requesterById = new Map(requesters.map((u) => [u.id, u]));

    const data = workspaces.map((w) => {
      const meta = requestMetadata(w.createdBy);
      const requester = meta.requesterId ? requesterById.get(String(meta.requesterId)) : null;
      return {
        id: w.id,
        name: w.name,
        status: w.status || 'PENDING',
        createdAt: w.createdAt,
        // Everything below comes from the application form. Missing answers stay
        // null so the UI can say "Not provided" instead of inventing one.
        requesterId: nullIfBlank(meta.requesterId),
        requesterName: requester?.name ?? nullIfBlank(meta.requesterName),
        requesterEmail: requester?.email ?? nullIfBlank(meta.email),
        requesterExists: Boolean(requester),
        institutionType: nullIfBlank(meta.institutionType),
        description: nullIfBlank(meta.description),
        contactName: nullIfBlank(meta.contactName),
        phone: nullIfBlank(meta.phone),
        altPhone: nullIfBlank(meta.altPhone),
        email: nullIfBlank(meta.email),
        studentsCount: nullIfBlank(meta.studentsCount),
        teachersCount: nullIfBlank(meta.teachersCount),
        academicType: nullIfBlank(meta.academicType),
        country: nullIfBlank(meta.country),
        state: nullIfBlank(meta.state),
        city: nullIfBlank(meta.city),
        address: nullIfBlank(meta.address),
        website: nullIfBlank(meta.website),
        socialLinks: (meta.socialLinks && typeof meta.socialLinks === 'object' ? meta.socialLinks : {}) as Record<
          string,
          string
        >,
        rejectionReason: nullIfBlank(meta.rejectionReason),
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
      return jsonError('FORBIDDEN', 'Only platform administrators can review workspace requests.', 403);
    }

    const body = (await req.json()) as {
      workspaceId?: string;
      action?: 'approve' | 'reject';
      rejectionReason?: string;
    };

    const { workspaceId, action } = body;
    if (!workspaceId) return jsonError('BAD_REQUEST', 'workspaceId is required.');
    if (action !== 'approve' && action !== 'reject') {
      return jsonError('BAD_REQUEST', 'action must be "approve" or "reject".');
    }

    const workspace = await prisma.workspace.findUnique({ where: { id: workspaceId } });
    if (!workspace) return jsonError('NOT_FOUND', 'Workspace request not found.', 404);

    const status = workspace.status || 'PENDING';
    if (status !== 'PENDING' && status !== 'REJECTED') {
      return jsonError('BAD_REQUEST', 'This request has already been approved.');
    }
    if (action === 'reject' && status === 'REJECTED') {
      return jsonError('BAD_REQUEST', 'This request has already been rejected.');
    }

    const meta = requestMetadata(workspace.createdBy);
    const requesterId = nullIfBlank(meta.requesterId);
    if (!requesterId) {
      return jsonError('BAD_REQUEST', 'This request has no applicant on record, so it cannot be reviewed.');
    }

    const requester = await prisma.user.findUnique({
      where: { id: requesterId },
      select: { id: true, name: true, email: true },
    });
    if (!requester) {
      return jsonError('NOT_FOUND', 'The applicant account no longer exists.', 404);
    }

    if (action === 'approve') {
      // Join code the principal shares with teachers and students.
      const letters = Array.from({ length: 3 }, () => String.fromCharCode(65 + Math.floor(Math.random() * 26))).join('');
      const digits = Math.floor(1000 + Math.random() * 9000);
      const code = `EXM-${letters}-${digits}`;

      const approvedMeta = { ...meta, code, approvedAt: new Date(), rejectionReason: '' };

      // Approving is one decision: the workspace, the principal's role, their
      // membership, the audit entry and the notification either all land or none do.
      await prisma.$transaction([
        prisma.workspace.update({
          where: { id: workspaceId },
          data: {
            status: 'ACTIVE',
            principalId: requesterId,
            createdBy: `JSON_REQ:${JSON.stringify(approvedMeta)}`,
          },
        }),
        prisma.user.update({
          where: { id: requesterId },
          data: { role: 'principal', mode: 'principal', workspaceId },
        }),
        prisma.workspaceMembership.upsert({
          where: { userId_workspaceId: { userId: requesterId, workspaceId } },
          create: { userId: requesterId, workspaceId, role: 'principal' },
          update: { role: 'principal' },
        }),
        prisma.schoolLog.create({
          data: { actionType: 'workspace_approved', entityId: workspaceId, role: ctx.role, userId: ctx.userId },
        }),
        // `SchoolLog` is the workspace's own activity feed; the platform audit log
        // at /admin/logs reads `Log`, which every Express admin action writes. This
        // decision was recorded only in the first, so approving an institution — one
        // of the two most consequential things an administrator can do — left no
        // trace on the screen built to show exactly that.
        prisma.log.create({
          data: {
            userId: ctx.userId,
            action: 'WORKSPACE_APPROVED',
            entity: 'WORKSPACE',
            entityId: workspaceId,
            metadata: { name: workspace.name, principalId: requesterId, code },
          },
        }),
        prisma.notification.create({
          data: {
            userId: requesterId,
            workspaceId,
            type: 'workspace_approved',
            title: 'Workspace approved',
            message: `"${workspace.name}" is approved. Share the join code ${code} with your teachers and students.`,
            isRead: false,
          },
        }),
      ]);

      return jsonOk({
        status: 'ACTIVE',
        workspaceId,
        code,
        principal: { id: requester.id, name: requester.name, email: requester.email },
      });
    }

    const reason = nullIfBlank(body.rejectionReason) ?? 'Incomplete institution information.';
    const rejectedMeta = { ...meta, rejectionReason: reason, rejectedAt: new Date() };

    await prisma.$transaction([
      prisma.workspace.update({
        where: { id: workspaceId },
        data: { status: 'REJECTED', createdBy: `JSON_REQ:${JSON.stringify(rejectedMeta)}` },
      }),
      prisma.schoolLog.create({
        data: { actionType: 'workspace_rejected', entityId: workspaceId, role: ctx.role, userId: ctx.userId },
      }),
      // See the note on the approve branch: this also belongs in the platform log.
      prisma.log.create({
        data: {
          userId: ctx.userId,
          action: 'WORKSPACE_REJECTED',
          entity: 'WORKSPACE',
          entityId: workspaceId,
          metadata: { name: workspace.name, requesterId, reason },
        },
      }),
      prisma.notification.create({
        data: {
          userId: requesterId,
          type: 'workspace_rejected',
          title: 'Workspace request rejected',
          message: `Your request for "${workspace.name}" was rejected. Reason: ${reason}`,
          isRead: false,
        },
      }),
    ]);

    return jsonOk({ status: 'REJECTED', workspaceId, reason });
  } catch (err) {
    return mapAuthzError(err);
  }
}
