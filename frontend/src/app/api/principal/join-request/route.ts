import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSchoolAuth, requirePrincipal, requireUser } from '@/lib/school/authz';
import { jsonOk, jsonError, mapAuthzError } from '@/lib/school/http';

const DECISION_ACTIONS = ['join_request_approved', 'join_request_rejected'];

/**
 * Admission requests for this workspace. By default only the pending queue,
 * which is what the dashboard counts; `?history=1` adds the requests that have
 * already been decided.
 *
 * An admission request is an `Invite` row with status `PENDING_APPROVAL`; a
 * plain platform invitation is an `Invite` row with status `PENDING`, so only
 * the former belongs here. A decided request keeps no decision timestamp of
 * its own, so the history is matched against the school log entries written
 * when it was approved or rejected.
 */
export async function GET(req: NextRequest) {
  try {
    const ctx = await requireSchoolAuth();
    requirePrincipal(ctx);

    const withHistory = new URL(req.url).searchParams.get('history') === '1';

    const [pending, decided] = await Promise.all([
      prisma.invite.findMany({
        where: { workspaceId: ctx.workspaceId, status: 'PENDING_APPROVAL' },
        orderBy: { createdAt: 'desc' },
      }),
      withHistory
        ? prisma.invite.findMany({
            where: { workspaceId: ctx.workspaceId, status: { in: ['ACCEPTED', 'REJECTED'] } },
            orderBy: { createdAt: 'desc' },
            take: 100,
          })
        : Promise.resolve([]),
    ]);

    const logs = decided.length
      ? await prisma.schoolLog.findMany({
          where: { entityId: { in: decided.map((i) => i.id) }, actionType: { in: DECISION_ACTIONS } },
          orderBy: { timestamp: 'desc' },
          select: { entityId: true, actionType: true, timestamp: true },
        })
      : [];
    const decisionByInvite = new Map<string, { actionType: string; timestamp: Date }>();
    for (const log of logs) {
      if (!decisionByInvite.has(log.entityId)) decisionByInvite.set(log.entityId, log);
    }

    // An accepted invitation that never went through this queue was a direct
    // invitation, not an admission request, so it stays out of the history.
    const history = decided.filter((i) => decisionByInvite.has(i.id) || i.status === 'REJECTED');

    const invites = [...pending, ...history];
    const users = await prisma.user.findMany({
      where: { email: { in: invites.map((i) => i.email) } },
      select: { id: true, name: true, email: true },
    });
    const userMap = new Map(users.map((u) => [u.email, u]));

    const data = invites.map((i) => ({
      id: i.id,
      name: userMap.get(i.email)?.name ?? null,
      email: i.email,
      requestedRole: (i.role || 'tutor').toLowerCase() === 'student' ? 'student' : 'teacher',
      requestDate: i.createdAt,
      status: i.status === 'PENDING_APPROVAL' ? 'pending' : i.status === 'ACCEPTED' ? 'approved' : 'rejected',
      decidedAt: decisionByInvite.get(i.id)?.timestamp ?? null,
    }));

    return jsonOk(data);
  } catch (err) {
    return mapAuthzError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    // Asking to join an institution is what someone does *before* they have a
    // workspace, so this cannot use requireSchoolAuth: that throws
    // NO_WORKSPACE and rejected every request this endpoint exists to serve.
    // Only the requester's identity and role are needed below.
    const ctx = await requireUser();

    const body = (await req.json()) as {
      joinCode: string;
      requestedRole?: string;
    };

    const joinCode = (body.joinCode || '').trim().toUpperCase();
    const requestedRole = body.requestedRole || 'Tutor';

    if (!joinCode) {
      return jsonError('BAD_REQUEST', 'Join Code is required.');
    }

    // Find the workspace by checking the serialized codes in active workspaces
    // We generated workspace codes as 'EXM-ABC-8421' and stored them in settings or custom createdBy strings
    const workspaces = await prisma.workspace.findMany({
      where: { status: 'ACTIVE' },
    });

    let targetWorkspace = null;
    for (const w of workspaces) {
      // Find code in createdBy metadata or settings
      let wCode = '';
      if (w.createdBy && w.createdBy.startsWith('JSON_REQ:')) {
        try {
          const meta = JSON.parse(w.createdBy.replace('JSON_REQ:', ''));
          wCode = meta.code || '';
        } catch {}
      }
      
      // Fallback matching
      if (wCode.toUpperCase() === joinCode || w.id.substring(0, 8).toUpperCase() === joinCode) {
        targetWorkspace = w;
        break;
      }
    }

    if (!targetWorkspace) {
      return jsonError('NOT_FOUND', 'Invalid Join Code. No active institution found matching this code.');
    }

    // Verify if user already belongs to this workspace
    const existingMembership = await prisma.workspaceMembership.findUnique({
      where: {
        userId_workspaceId: {
          userId: ctx.userId,
          workspaceId: targetWorkspace.id,
        },
      },
    });

    if (existingMembership) {
      return jsonError('BAD_REQUEST', 'You are already a member of this workspace.');
    }

    // Retrieve user email
    const user = await prisma.user.findUnique({
      where: { id: ctx.userId },
      select: { email: true },
    });

    if (!user) return jsonError('UNAUTHORIZED', 'User profile not found');

    // Prevent duplicate pending requests for the same workspace
    const existingRequest = await prisma.invite.findFirst({
      where: {
        email: user.email,
        workspaceId: targetWorkspace.id,
        status: 'PENDING_APPROVAL',
      },
    });

    if (existingRequest) {
      return jsonError('BAD_REQUEST', 'You already have a pending join request for this workspace.');
    }

    // Store join request as Invite status = 'PENDING_APPROVAL'
    const invite = await prisma.invite.create({
      data: {
        email: user.email,
        role: requestedRole,
        workspaceId: targetWorkspace.id,
        status: 'PENDING_APPROVAL',
      },
    });

    await prisma.schoolLog.create({
      data: {
        actionType: 'join_request_submitted',
        entityId: invite.id,
        role: ctx.role,
        userId: ctx.userId,
      },
    });

    // Notify the workspace principal
    if (targetWorkspace.principalId) {
      await prisma.notification.create({
        data: {
          userId: targetWorkspace.principalId,
          workspaceId: targetWorkspace.id,
          type: 'join_request_submitted',
          title: 'New Join Request',
          message: `${ctx.role === 'student' ? 'Student' : 'Tutor'} wishes to join your workspace.`,
          isRead: false,
        },
      });
    }

    return jsonOk({
      id: invite.id,
      workspaceName: targetWorkspace.name,
      status: 'PENDING_APPROVAL',
    }, { status: 201 });
  } catch (err) {
    return mapAuthzError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const ctx = await requireSchoolAuth();
    // Approving a request moves an account into this workspace and sets its
    // role, so only the principal may decide one.
    requirePrincipal(ctx);

    const body = (await req.json()) as {
      requestId: string;
      action: 'approve' | 'reject';
    };

    const { requestId, action } = body;
    if (!requestId) return jsonError('BAD_REQUEST', 'requestId is required.');

    const invite = await prisma.invite.findUnique({ where: { id: requestId } });
    if (!invite || invite.workspaceId !== ctx.workspaceId) {
      return jsonError('NOT_FOUND', 'Join request not found in your workspace.');
    }
    if (invite.status !== 'PENDING_APPROVAL') {
      return jsonError('BAD_REQUEST', 'This request has already been decided.');
    }

    const applicant = await prisma.user.findUnique({
      where: { email: invite.email },
      select: { id: true, name: true },
    });

    if (!applicant) return jsonError('NOT_FOUND', 'Applicant profile not found.');

    if (action === 'approve') {
      const isStudent = invite.role.toLowerCase() === 'student';

      // Membership, workspace link and invite status move together: a partial
      // approval would leave the applicant in a workspace they cannot use.
      await prisma.$transaction([
        prisma.workspaceMembership.upsert({
          where: {
            userId_workspaceId: {
              userId: applicant.id,
              workspaceId: ctx.workspaceId,
            },
          },
          create: {
            userId: applicant.id,
            workspaceId: ctx.workspaceId,
            role: isStudent ? 'student' : 'tutor',
          },
          update: {},
        }),
        prisma.user.update({
          where: { id: applicant.id },
          data: {
            workspaceId: ctx.workspaceId,
            role: isStudent ? 'student' : 'teacher',
          },
        }),
        prisma.invite.update({
          where: { id: requestId },
          data: { status: 'ACCEPTED' },
        }),
        prisma.schoolLog.create({
          data: {
            actionType: 'join_request_approved',
            entityId: requestId,
            role: ctx.role,
            userId: ctx.userId,
          },
        }),
      ]);

      // Notify applicant
      await prisma.notification.create({
        data: {
          userId: applicant.id,
          workspaceId: ctx.workspaceId,
          type: 'join_request_approved',
          title: 'Join Request Approved',
          message: 'Congratulations! Your request to join the workspace has been approved.',
          isRead: false,
        },
      });

      return jsonOk({ id: requestId, status: 'approved' });
    }

    if (action === 'reject') {
      await prisma.$transaction([
        prisma.invite.update({
          where: { id: requestId },
          data: { status: 'REJECTED' },
        }),
        prisma.schoolLog.create({
          data: {
            actionType: 'join_request_rejected',
            entityId: requestId,
            role: ctx.role,
            userId: ctx.userId,
          },
        }),
      ]);

      // Notify applicant
      await prisma.notification.create({
        data: {
          userId: applicant.id,
          workspaceId: ctx.workspaceId,
          type: 'join_request_rejected',
          title: 'Join Request Rejected',
          message: 'Your request to join the workspace has been rejected by the Principal.',
          isRead: false,
        },
      });

      return jsonOk({ id: requestId, status: 'rejected' });
    }

    return jsonError('BAD_REQUEST', 'Unknown action');
  } catch (err) {
    return mapAuthzError(err);
  }
}
