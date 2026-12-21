import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import prisma from '../lib/prisma';
import { createSystemLog } from '../services/log.service';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { isMailConfigured, sendUserInvitationEmail } from '../services/mail.service';
import * as parentLinkService from '../services/parentLink.service';
import logger from '../lib/logger';

/**
 * Every role a platform administrator is allowed to put on an account, as the
 * database stores them (lowercase). `tutor` is the legacy spelling of `teacher`
 * and is accepted because existing rows use it.
 *
 * This is the single list for the whole admin surface on purpose. It used to be
 * duplicated, and `editUser` had no list at all: `PUT /api/admin/users/:id`
 * wrote `role` through verbatim while `POST /api/admin/assign-role` validated
 * it, so an administrator could mint a `superadmin` — a role no sign-up path can
 * produce and which opens the separate `/api/superadmin` route group — or store
 * an arbitrary typo that no permission check recognises.
 */
const ASSIGNABLE_ROLES = ['org_admin', 'principal', 'teacher', 'tutor', 'student', 'parent'] as const;

function normalizeAssignableRole(role: unknown): string | null {
  const value = String(role ?? '').trim().toLowerCase();
  return (ASSIGNABLE_ROLES as readonly string[]).includes(value) ? value : null;
}

// -------------------------------------------------------------
// 1. USER CONTROLLERS
// -------------------------------------------------------------

export const getAllUsers = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { role, status, search } = req.query;

    const where: any = {};
    
    if (role) {
      where.role = role as string;
    }
    
    if (status) {
      where.status = status as string;
    }

    if (search) {
      where.OR = [
        { name: { contains: search as string, mode: 'insensitive' } },
        { email: { contains: search as string, mode: 'insensitive' } },
      ];
    }

    const users = await prisma.user.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        status: true,
        isActive: true,
        workspaceId: true,
        createdAt: true,
        memberships: {
          select: {
            workspaceId: true,
          },
        },
      }
    });

    res.status(200).json({
      success: true,
      data: users,
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      code: 'SERVER_ERROR',
      message: error.message || 'Internal server error',
    });
  }
};

export const updateUserStatus = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = req.params.id as string;
    const status = req.body.status as string; // ACTIVE, INACTIVE

    if (!status || !['ACTIVE', 'INACTIVE'].includes(status)) {
      res.status(400).json({
        success: false,
        code: 'INVALID_STATUS',
        message: 'Status must be ACTIVE or INACTIVE',
      });
      return;
    }

    // Deactivating your own account signs you straight out of the only surface that
    // could undo it. The row menu already refuses it; this is the same rule where it
    // can actually be relied on, and it also covers the bulk path, which selects by
    // checkbox and did not exclude the signed-in administrator.
    if (req.user?.userId && req.user.userId === id && status === 'INACTIVE') {
      res.status(400).json({
        success: false,
        code: 'CANNOT_MODIFY_SELF',
        message: 'You cannot deactivate your own account. Ask another platform administrator.',
      });
      return;
    }

    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) {
      res.status(404).json({
        success: false,
        code: 'USER_NOT_FOUND',
        message: 'User not found',
      });
      return;
    }

    const isActive = status === 'ACTIVE';

    const updatedUser = await prisma.user.update({
      where: { id },
      data: {
        status,
        isActive,
      },
      select: { id: true, name: true, email: true, role: true, status: true, isActive: true },
    });

    // Audit Logging
    const actorId = req.user?.userId || 'system';
    await createSystemLog({
      userId: actorId,
      // Not ROLE_ASSIGNED: nothing about the role changed, and the audit screen
      // showed every deactivation as "Role assigned".
      action: 'USER_UPDATED',
      entity: 'USER',
      entityId: id,
      metadata: { email: user.email, status, action: 'STATUS_TOGGLED' },
    });

    res.status(200).json({
      success: true,
      message: `User status successfully set to ${status}`,
      data: updatedUser,
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      code: 'SERVER_ERROR',
      message: error.message || 'Internal server error',
    });
  }
};

export const editUser = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = req.params.id as string;
    const { name, email, role, workspaceId, workspaceIds, status } = req.body;

    // Validate before touching anything: `role` and `status` are free-text columns
    // that the whole permission system reads, so an unrecognised value here is not
    // a cosmetic problem — it either unlocks a route group no sign-up path can
    // reach (`superadmin`) or leaves an account with a role nothing matches.
    let normalizedRole: string | undefined;
    if (role !== undefined) {
      const valid = normalizeAssignableRole(role);
      if (!valid) {
        res.status(400).json({
          success: false,
          code: 'INVALID_ROLE',
          message: `Role must be one of: ${ASSIGNABLE_ROLES.join(', ')}`,
        });
        return;
      }
      normalizedRole = valid;
    }

    let normalizedStatus: string | undefined;
    if (status !== undefined) {
      const value = String(status).trim().toUpperCase();
      if (!['ACTIVE', 'INACTIVE', 'INVITED'].includes(value)) {
        res.status(400).json({
          success: false,
          code: 'INVALID_STATUS',
          message: 'Status must be ACTIVE, INACTIVE or INVITED',
        });
        return;
      }
      normalizedStatus = value;
    }

    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) {
      res.status(404).json({
        success: false,
        code: 'USER_NOT_FOUND',
        message: 'User not found',
      });
      return;
    }

    const updateData: any = {};
    if (name !== undefined) updateData.name = name;
    if (email !== undefined) {
      if (email !== user.email) {
        const emailExists = await prisma.user.findUnique({ where: { email } });
        if (emailExists) {
          res.status(400).json({
            success: false,
            code: 'EMAIL_IN_USE',
            message: 'Email address already in use by another user',
          });
          return;
        }
      }
      updateData.email = email;
    }
    if (normalizedRole !== undefined) updateData.role = normalizedRole;
    if (normalizedStatus !== undefined) {
      updateData.status = normalizedStatus;
      updateData.isActive = normalizedStatus === 'ACTIVE';
    }

    let activeWorkspaceId = workspaceId;
    if (Array.isArray(workspaceIds)) {
      activeWorkspaceId = workspaceIds[0] || null;
    }

    if (activeWorkspaceId !== undefined) {
      updateData.workspaceId = activeWorkspaceId || null;
    }

    const updatedUser = await prisma.user.update({
      where: { id },
      data: updateData,
    });

    const membershipRole = (normalizedRole ?? user.role ?? '').toLowerCase();

    if (Array.isArray(workspaceIds)) {
      // 1. Delete memberships no longer assigned
      await prisma.workspaceMembership.deleteMany({
        where: {
          userId: id,
          workspaceId: { notIn: workspaceIds },
        },
      });

      // 2. Upsert memberships for selected workspaces
      for (const wsId of workspaceIds) {
        await prisma.workspaceMembership.upsert({
          where: {
            userId_workspaceId: { userId: id, workspaceId: wsId },
          },
          update: { role: membershipRole },
          create: {
            userId: id,
            workspaceId: wsId,
            role: membershipRole,
          },
        });
      }
    } else if (workspaceId !== undefined) {
      if (workspaceId) {
        await prisma.workspaceMembership.upsert({
          where: {
            userId_workspaceId: { userId: id, workspaceId },
          },
          update: { role: membershipRole },
          create: {
            userId: id,
            workspaceId,
            role: membershipRole,
          },
        });
      } else if (user.workspaceId) {
        await prisma.workspaceMembership.deleteMany({
          where: { userId: id, workspaceId: user.workspaceId },
        });
      }
    }

    // Only demoting someone out of the principal role should release the workspaces
    // they lead. The comparison used to be `role !== 'PRINCIPAL'` against a column
    // that stores `principal`, so *promoting* an account to principal stripped it of
    // every workspace it already led, leaving those workspaces with no owner.
    if (normalizedRole !== undefined && normalizedRole !== 'principal') {
      await prisma.workspace.updateMany({
        where: { principalId: id },
        data: { principalId: null },
      });
    }

    const actorId = req.user?.userId || 'system';
    const roleChanged = normalizedRole !== undefined && normalizedRole !== (user.role || '').toLowerCase();
    await createSystemLog({
      userId: actorId,
      // A role change is the one edit that changes what this account can reach, so
      // it is recorded as its own action instead of hiding inside a generic update.
      action: roleChanged ? 'ROLE_ASSIGNED' : 'USER_UPDATED',
      entity: 'USER',
      entityId: id,
      metadata: {
        email: updatedUser.email,
        name,
        ...(normalizedRole !== undefined ? { role: normalizedRole, previousRole: user.role } : {}),
        workspaceId,
        ...(normalizedStatus !== undefined ? { status: normalizedStatus } : {}),
        action: 'USER_EDITED',
      },
    });

    res.status(200).json({
      success: true,
      message: 'User details updated successfully',
      data: updatedUser,
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      code: 'SERVER_ERROR',
      message: error.message || 'Internal server error',
    });
  }
};

export const deleteUser = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = req.params.id as string;

    // Same reason as updateUserStatus: an administrator deleting their own account
    // locks themselves out irreversibly, and the bulk path could select it.
    if (req.user?.userId && req.user.userId === id) {
      res.status(400).json({
        success: false,
        code: 'CANNOT_MODIFY_SELF',
        message: 'You cannot delete your own account. Ask another platform administrator.',
      });
      return;
    }

    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) {
      res.status(404).json({
        success: false,
        code: 'USER_NOT_FOUND',
        message: 'User not found',
      });
      return;
    }

    await prisma.workspace.updateMany({
      where: { principalId: id },
      data: { principalId: null },
    });

    await prisma.parentStudentLink.deleteMany({
      where: { parentUserId: id },
    });

    // Soft-delete rather than hard-delete: a real DELETE here would cascade through every
    // FK still pointed at Cascade (sessions, memberships) and hit a hard Restrict wall on every
    // FK guarding an academic/audit record (exams they authored, attempts they took, grades,
    // logs) — by design, since that history must outlive the account that produced it. Reusing
    // isActive/status (already respected by auth.middleware's login/session checks) means a
    // "deleted" account is immediately unable to authenticate, same as before, without erasing
    // the record.
    await prisma.user.update({
      where: { id },
      data: { isActive: false, status: 'INACTIVE', deletedAt: new Date() },
    });

    const actorId = req.user?.userId || 'system';
    await createSystemLog({
      userId: actorId,
      action: 'USER_DELETED',
      entity: 'USER',
      entityId: id,
      metadata: { email: user.email, name: user.name, action: 'USER_DELETED' },
    });

    res.status(200).json({
      success: true,
      // The account is disabled, not erased — see the comment on the update above.
      // The old message claimed it was "removed from the system", which it is not.
      message: 'User deleted. The account can no longer sign in and its records are kept.',
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      code: 'SERVER_ERROR',
      message: error.message || 'Internal server error',
    });
  }
};

// -------------------------------------------------------------
// 2. WORKSPACE CONTROLLERS
// -------------------------------------------------------------

export const getAllWorkspaces = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const workspaces = await prisma.workspace.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        memberships: {
          select: { userId: true },
        },
      },
    });

    // We need to fetch principal names manually or efficiently
    const principalIds = workspaces.map(w => w.principalId).filter(Boolean) as string[];
    const principals = await prisma.user.findMany({
      where: { id: { in: principalIds } },
      select: { id: true, name: true },
    });

    const principalMap = new Map(principals.map(p => [p.id, p.name]));

    const formattedWorkspaces = workspaces.map(w => ({
      id: w.id,
      name: w.name,
      status: w.status,
      createdBy: w.createdBy,
      principalId: w.principalId,
      principalName: w.principalId ? (principalMap.get(w.principalId) || 'Unknown') : 'Unassigned',
      userCount: w.memberships.length,
      createdAt: w.createdAt,
    }));

    res.status(200).json({
      success: true,
      data: formattedWorkspaces,
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      code: 'SERVER_ERROR',
      message: error.message || 'Internal server error',
    });
  }
};

export const createWorkspace = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { name, principalId } = req.body;

    if (!name || name.trim() === '') {
      res.status(400).json({
        success: false,
        code: 'MISSING_NAME',
        message: 'Workspace name is required',
      });
      return;
    }

    const actorId = req.user?.userId || 'system';

    /**
     * Generates a unique, short, and brand-consistent 8-character Workspace ID.
     * The ID is prefixed with 'ES-' (EDUsphere) followed by 5 random uppercase letters/numbers.
     * Exposes a user-friendly mnemonic code (e.g. ES-6MCED) instead of long UUID database keys,
     * protecting DB schema privacy and making it extremely easy for users to type and share.
     * Alphanumeric characters exclude highly confusing ones like 0, O, I, 1, and L to ensure
     * ease of reading and typing.
     */
    const generateWorkspaceId = async (): Promise<string> => {
      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      let attempts = 0;
      while (attempts < 50) {
        let code = 'ES-';
        for (let i = 0; i < 5; i++) {
          code += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        const existing = await prisma.workspace.findUnique({ where: { id: code } });
        if (!existing) return code;
        attempts++;
      }
      return `ES-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
    };
    const workspaceId = await generateWorkspaceId();

    // A workspace whose `principalId` points at someone with no membership in it is
    // a half-created institution: the pointer says they own it, nothing grants them
    // access. The two writes used to be separate, so a failure between them left
    // exactly that. One transaction, and `upsert` rather than `create` so re-running
    // it cannot fail on a membership that already exists.
    const [workspace] = await prisma.$transaction([
      prisma.workspace.create({
        data: {
          id: workspaceId,
          name,
          createdBy: actorId,
          principalId: principalId || null,
        },
      }),
      ...(principalId
        ? [
            prisma.workspaceMembership.upsert({
              where: { userId_workspaceId: { userId: principalId, workspaceId } },
              update: { role: 'principal' },
              create: { userId: principalId, workspaceId, role: 'principal' },
            }),
          ]
        : []),
    ]);

    // Audit Logging
    await createSystemLog({
      userId: actorId,
      action: 'WORKSPACE_CREATED',
      entity: 'WORKSPACE',
      entityId: workspace.id,
      metadata: { name: workspace.name, principalId },
    });

    res.status(201).json({
      success: true,
      message: 'Workspace created successfully',
      data: workspace,
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      code: 'SERVER_ERROR',
      message: error.message || 'Internal server error',
    });
  }
};

export const assignPrincipal = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = req.params.id as string; // Workspace ID
    const principalId = req.body.principalId as string;

    if (!principalId) {
      res.status(400).json({
        success: false,
        code: 'MISSING_PRINCIPAL_ID',
        message: 'Principal ID is required',
      });
      return;
    }

    const workspace = await prisma.workspace.findUnique({ where: { id } });
    if (!workspace) {
      res.status(404).json({
        success: false,
        code: 'WORKSPACE_NOT_FOUND',
        message: 'Workspace not found',
      });
      return;
    }

    // `User.role` stores `principal`, not `PRINCIPAL`, so comparing against the
    // upper-case spelling refused every real principal and made this endpoint
    // impossible to use. Case-insensitive, like `authorizeRoles`.
    const principal = await prisma.user.findUnique({ where: { id: principalId } });
    if (!principal || (principal.role || '').toLowerCase() !== 'principal') {
      res.status(400).json({
        success: false,
        code: 'INVALID_PRINCIPAL',
        message: 'Assigned user must exist and have the PRINCIPAL role',
      });
      return;
    }

    const updatedWorkspace = await prisma.workspace.update({
      where: { id },
      data: { principalId },
    });

    // Upsert membership for this principal inside the workspace
    await prisma.workspaceMembership.upsert({
      where: {
        userId_workspaceId: { userId: principalId, workspaceId: id },
      },
      update: { role: 'principal' },
      create: {
        userId: principalId,
        workspaceId: id,
        role: 'principal',
      },
    });

    // Update user's workspaceId column to match (since a user can have a primary workspaceId)
    await prisma.user.update({
      where: { id: principalId },
      data: { workspaceId: id },
    });

    // Audit Logging
    const actorId = req.user?.userId || 'system';
    await createSystemLog({
      userId: actorId,
      action: 'ROLE_ASSIGNED',
      entity: 'USER',
      entityId: principalId,
      metadata: { role: 'PRINCIPAL', workspaceId: id, workspaceName: workspace.name },
    });

    res.status(200).json({
      success: true,
      message: `Successfully assigned Principal ${principal.name} to Workspace ${workspace.name}`,
      data: updatedWorkspace,
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      code: 'SERVER_ERROR',
      message: error.message || 'Internal server error',
    });
  }
};

// -------------------------------------------------------------
// 3. INVITATION CONTROLLERS
// -------------------------------------------------------------

export const getAllInvites = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    // `Invite` is one of the tenant-scoped models in lib/prisma.ts: a findMany with
    // no `workspaceId` in its where gets the caller's own workspace injected. That
    // is right everywhere else and wrong here — this is the platform-wide list.
    // Naming the key (even as undefined, which Prisma ignores) opts out explicitly,
    // so an administrator who also belongs to a workspace still sees every row.
    const invites = await prisma.invite.findMany({
      where: { workspaceId: undefined },
      orderBy: { createdAt: 'desc' },
    });

    res.status(200).json({
      success: true,
      data: invites,
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      code: 'SERVER_ERROR',
      message: error.message || 'Internal server error',
    });
  }
};

export const sendInvite = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { email, role, workspaceId, workspaceIds } = req.body;

    if (!email || !role) {
      res.status(400).json({
        success: false,
        code: 'MISSING_FIELDS',
        message: 'Email and role are required',
      });
      return;
    }

    // `User.role` is stored lowercase everywhere else (signup, the seed script,
    // workspace membership), so normalise here rather than writing a second
    // casing into the same column. Either case is accepted from the client.
    const validRoles = ['org_admin', 'principal', 'teacher', 'student'];
    const normalizedRole = String(role).toLowerCase();
    if (!validRoles.includes(normalizedRole)) {
      res.status(400).json({
        success: false,
        code: 'INVALID_ROLE',
        message: `Role must be one of: ${validRoles.join(', ')}`,
      });
      return;
    }

    // Check if user already exists
    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      res.status(400).json({
        success: false,
        code: 'USER_EXISTS',
        message: 'A user with this email address already exists in the system',
      });
      return;
    }

    const actorId = req.user?.userId || 'system';
    const actor = req.user?.userId
      ? await prisma.user.findUnique({
          where: { id: req.user.userId },
          select: { name: true },
        })
      : null;

    // Create invite record
    const invite = await prisma.invite.create({
      data: {
        email,
        role: normalizedRole,
        workspaceId: workspaceId || null,
        status: 'PENDING',
      },
    });

    let activeWorkspaceId = workspaceId;
    let finalWorkspaceIds: string[] = [];
    if (Array.isArray(workspaceIds)) {
      activeWorkspaceId = workspaceIds[0] || null;
      finalWorkspaceIds = workspaceIds;
    } else if (workspaceId) {
      finalWorkspaceIds = [workspaceId];
    }

    // Initialize an INVITED user in inactive state so they can register later.
    // Each invite gets its own randomly generated temporary password (emailed to the
    // invitee below) instead of a single shared default password.
    const defaultPassword = crypto.randomBytes(9).toString('base64').replace(/[^A-Za-z0-9]/g, '') + 'Aa1!';
    const passwordHash = await bcrypt.hash(defaultPassword, 12);
    /**
     * Generates a unique, short, and brand-consistent 8-character User ID.
     * Combines a role-specific prefix (e.g. TR- for teachers, ST- for students, PR- for principals)
     * with a random 5-character alphanumeric block for maximum user readability and privacy.
     * Alphanumeric characters exclude highly confusing ones like 0, O, I, 1, and L to ensure
     * legibility when sharing.
     */
    const generateFancyUserId = async (userRole: string): Promise<string> => {
      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      let prefix = 'US-';
      const roleLower = userRole.toLowerCase();
      if (roleLower === 'student') prefix = 'ST-';
      else if (roleLower === 'tutor' || roleLower === 'teacher') prefix = 'TR-';
      else if (roleLower === 'principal') prefix = 'PR-';
      else if (roleLower === 'org_admin') prefix = 'AD-';

      let attempts = 0;
      while (attempts < 50) {
        let code = prefix;
        for (let i = 0; i < 5; i++) {
          code += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        const existing = await prisma.user.findUnique({ where: { id: code } });
        if (!existing) return code;
        attempts++;
      }
      return `${prefix}${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
    };
    const userId = await generateFancyUserId(normalizedRole);

    const pendingUser = await prisma.user.create({
      data: {
        id: userId,
        name: email.split('@')[0],
        email,
        passwordHash,
        role: normalizedRole,
        status: 'INVITED',
        isActive: false, // Inactive until registered/accepted
        workspaceId: activeWorkspaceId || null,
      },
    });

    // Create memberships
    if (finalWorkspaceIds.length > 0) {
      for (const wsId of finalWorkspaceIds) {
        await prisma.workspaceMembership.create({
          data: {
            userId: pendingUser.id,
            workspaceId: wsId,
            role: role.toLowerCase(),
          },
        });
      }
    }

    const workspaceNames = finalWorkspaceIds.length
      ? await prisma.workspace.findMany({
          where: { id: { in: finalWorkspaceIds } },
          select: { name: true },
          orderBy: { name: 'asc' },
        })
      : [];

    const workspaceName = workspaceNames.map((item) => item.name).join(', ');

    // Audit Logging
    await createSystemLog({
      userId: actorId,
      action: 'INVITE_SENT',
      entity: 'INVITE',
      entityId: invite.id,
      metadata: { email, role, workspaceId },
    });

    await createSystemLog({
      userId: actorId,
      action: 'USER_CREATED',
      entity: 'USER',
      entityId: pendingUser.id,
      metadata: { email, role, status: 'INVITED' },
    });

    let mailStatus: 'sent' | 'skipped' | 'failed' = 'skipped';
    let mailError: string | undefined;

    if (isMailConfigured()) {
      try {
        await sendUserInvitationEmail({
          to: email,
          invitedRole: role,
          invitedByName: actor?.name,
          workspaceName: workspaceName || null,
          temporaryPassword: defaultPassword,
        });
        mailStatus = 'sent';
      } catch (error: any) {
        mailStatus = 'failed';
        mailError = error?.message || 'Unknown mail error';
        logger.error({ err: mailError }, '[mail] Failed to send invitation email');
      }
    }

    res.status(201).json({
      success: true,
      message: mailStatus === 'sent'
        ? 'Invitation created and email sent successfully'
        : 'Invitation created successfully',
      data: {
        ...invite,
        // Only expose the temporary password when it could not be emailed —
        // otherwise the admin has no other way to hand it to the invitee.
        ...(mailStatus !== 'sent' ? { password: defaultPassword } : {}),
        mailStatus,
        ...(mailError ? { mailError } : {}),
      },
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      code: 'SERVER_ERROR',
      message: error.message || 'Internal server error',
    });
  }
};

// -------------------------------------------------------------
// 4. LOG CONTROLLERS
// -------------------------------------------------------------

export const getAllLogs = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { userId, action, entity } = req.query;

    const where: any = {};

    if (userId) {
      where.userId = userId as string;
    }

    if (action) {
      where.action = action as string;
    }

    if (entity) {
      where.entity = entity as string;
    }

    const logs = await prisma.log.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 200, // safety cap
    });

    // Populate user names for readability
    const userIds = Array.from(new Set(logs.map(l => l.userId))).filter(Boolean);
    const users = await prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, name: true, email: true },
    });

    const userMap = new Map(users.map(u => [u.id, u]));

    const formattedLogs = logs.map(l => {
      const user = userMap.get(l.userId);
      return {
        id: l.id,
        userId: l.userId,
        userName: user ? user.name : 'System/Unknown',
        userEmail: user ? user.email : '',
        action: l.action,
        entity: l.entity,
        entityId: l.entityId,
        metadata: l.metadata,
        createdAt: l.createdAt,
      };
    });

    res.status(200).json({
      success: true,
      data: formattedLogs,
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      code: 'SERVER_ERROR',
      message: error.message || 'Internal server error',
    });
  }
};

// Legacy support
export const assignRoleController = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { email, role } = req.body;

    if (!email || !role) {
      res.status(400).json({ success: false, code: 'MISSING_FIELDS', message: 'Email and role are required' });
      return;
    }

    // Same allowlist as `editUser` — see ASSIGNABLE_ROLES. The two used to carry
    // their own lists and drifted apart, which is how the unvalidated one became
    // a way to mint a role the validated one refuses.
    const normalizedRole = normalizeAssignableRole(role);
    if (!normalizedRole) {
      res.status(400).json({ success: false, code: 'INVALID_ROLE', message: `Role must be one of: ${ASSIGNABLE_ROLES.join(', ')}` });
      return;
    }

    const updatedUser = await prisma.user.update({
      where: { email },
      data: { role: normalizedRole },
    });

    const actorId = req.user?.userId || 'system';
    await createSystemLog({
      userId: actorId,
      action: 'ROLE_ASSIGNED',
      entity: 'USER',
      entityId: updatedUser.id,
      metadata: { email, role },
    });

    res.status(200).json({ success: true, message: `Successfully assigned role '${role}' to ${email}`, data: updatedUser });
  } catch (error: any) {
    res.status(500).json({ success: false, code: 'SERVER_ERROR', message: error.message || 'Internal server error' });
  }
};

export const editWorkspace = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = req.params.id as string;
    const { name, principalId } = req.body;

    const workspace = await prisma.workspace.findUnique({ where: { id } });
    if (!workspace) {
      res.status(404).json({ success: false, code: 'WORKSPACE_NOT_FOUND', message: 'Workspace not found' });
      return;
    }

    const updated = await prisma.workspace.update({
      where: { id },
      data: {
        name: name !== undefined ? name.trim() : undefined,
        principalId: principalId !== undefined ? (principalId || null) : undefined,
      },
    });

    // Update workspaceMembership if principalId changed
    if (principalId !== undefined) {
      await prisma.workspaceMembership.deleteMany({
        where: {
          workspaceId: id,
          role: 'principal',
        },
      });

      if (principalId) {
        await prisma.workspaceMembership.create({
          data: {
            userId: principalId,
            workspaceId: id,
            role: 'principal',
          },
        });
      }
    }

    // Audit Logging
    const actorId = req.user?.userId || 'system';
    await createSystemLog({
      userId: actorId,
      action: 'WORKSPACE_UPDATED',
      entity: 'WORKSPACE',
      entityId: id,
      metadata: { name: updated.name, principalId },
    });

    res.status(200).json({ success: true, message: 'Workspace updated successfully', data: updated });
  } catch (error: any) {
    res.status(500).json({ success: false, code: 'SERVER_ERROR', message: error.message || 'Internal server error' });
  }
};

export const deleteWorkspace = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = req.params.id as string;

    const workspace = await prisma.workspace.findUnique({ where: { id } });
    if (!workspace) {
      res.status(404).json({ success: false, code: 'WORKSPACE_NOT_FOUND', message: 'Workspace not found' });
      return;
    }

    /**
     * Every `workspaceId` foreign key cascades, so a plain delete here destroys the
     * institution's exams, questions, attempts, results, materials, uploads,
     * timetable, classes, subjects, conversations and notifications, permanently
     * and with nothing to undo it from. Worse, `User.workspaceId` carries no
     * foreign key at all: the accounts themselves survive, still pointing at a
     * workspace that no longer exists, so their members can sign in to an empty
     * shell forever.
     *
     * Suspending is the reversible action the admin panel actually offers (PATCH
     * /api/admin/workspaces with `action: "suspend"`), and it is what the
     * Workspaces screen uses. So this endpoint now deletes only a workspace that
     * holds nothing, and says which rows are in the way otherwise, instead of
     * taking an institution's history with it.
     */
    const [members, classes, exams, questions, materials, results] = await Promise.all([
      prisma.workspaceMembership.count({ where: { workspaceId: id } }),
      prisma.class.count({ where: { workspaceId: id } }),
      prisma.exam.count({ where: { workspaceId: id } }),
      prisma.question.count({ where: { workspaceId: id } }),
      prisma.material.count({ where: { workspaceId: id } }),
      prisma.result.count({ where: { workspaceId: id } }),
    ]);

    const blocking = { members, classes, exams, questions, materials, results };
    const total = Object.values(blocking).reduce((sum, n) => sum + n, 0);
    if (total > 0) {
      res.status(409).json({
        success: false,
        code: 'WORKSPACE_NOT_EMPTY',
        message:
          'This workspace still holds records, and deleting it would destroy them permanently. Suspend it instead.',
        data: blocking,
      });
      return;
    }

    // Nothing is left to cascade, but `User.workspaceId` has no foreign key, so any
    // account still pointing here has to be released by hand or it dangles.
    await prisma.$transaction([
      prisma.user.updateMany({ where: { workspaceId: id }, data: { workspaceId: null } }),
      prisma.workspace.delete({ where: { id } }),
    ]);

    // Audit Logging
    const actorId = req.user?.userId || 'system';
    await createSystemLog({
      userId: actorId,
      action: 'WORKSPACE_DELETED',
      entity: 'WORKSPACE',
      entityId: id,
      metadata: { name: workspace.name, status: workspace.status },
    });

    res.status(200).json({ success: true, message: 'Workspace deleted successfully' });
  } catch (error: any) {
    res.status(500).json({ success: false, code: 'SERVER_ERROR', message: error.message || 'Internal server error' });
  }
};

export const getAdminProfile = async (req: AuthRequest, res: Promise<any> | any): Promise<void> => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      res.status(401).json({ success: false, code: 'UNAUTHORIZED', message: 'Not logged in' });
      return;
    }
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true, role: true, status: true }
    });
    if (!user) {
      res.status(404).json({ success: false, code: 'USER_NOT_FOUND', message: 'User not found' });
      return;
    }
    res.status(200).json({ success: true, data: user });
  } catch (error: any) {
    res.status(500).json({ success: false, code: 'SERVER_ERROR', message: error.message || 'Internal server error' });
  }
};

// -------------------------------------------------------------
// 5. PARENT-LINK CONTROLLERS
// -------------------------------------------------------------

export const getParentLinks = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { status } = req.query;
    const where: any = {};
    if (status) where.status = status as string;

    const links = await prisma.parentStudentLink.findMany({
      where,
      include: {
        Student: { select: { id: true, name: true, email: true } },
        Parent: { select: { id: true, name: true, email: true } },
      },
      orderBy: { id: 'desc' },
    });

    res.status(200).json({ success: true, data: links });
  } catch (error: any) {
    res.status(500).json({ success: false, code: 'SERVER_ERROR', message: error.message || 'Internal server error' });
  }
};

export const approveParentLink = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = req.params.id as string;
    const actorId = req.user?.userId || 'system';
    const updated = await parentLinkService.approveLink(id, actorId);
    res.status(200).json({ success: true, message: 'Parent link approved successfully', data: updated });
  } catch (error: any) {
    res.status(400).json({ success: false, code: 'PARENT_LINK_ERROR', message: error.message || 'Internal server error' });
  }
};

export const rejectParentLink = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = req.params.id as string;
    const actorId = req.user?.userId || 'system';
    const result = await parentLinkService.rejectLink(id, actorId);
    res.status(200).json({ success: true, message: 'Parent link rejected successfully', data: result });
  } catch (error: any) {
    res.status(400).json({ success: false, code: 'PARENT_LINK_ERROR', message: error.message || 'Internal server error' });
  }
};

