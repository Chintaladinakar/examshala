import { Response } from 'express';
import bcrypt from 'bcryptjs';
import { AuthRequest } from '../middleware/auth.middleware';
import prisma from '../lib/prisma';
import { isMailConfigured, sendUserInvitationEmail } from '../services/mail.service';
import logger from '../lib/logger';

const MEMBER_ROLES = ['teacher', 'tutor', 'student'];

async function loadPrincipal(req: AuthRequest, res: Response) {
  const user = await prisma.user.findUnique({ where: { id: req.user?.userId } });
  if (!user || !user.workspaceId) {
    res.status(400).json({ success: false, code: 'MISSING_WORKSPACE', message: 'Workspace mapping not found.' });
    return null;
  }
  if (user.role.toLowerCase() !== 'principal') {
    res.status(403).json({ success: false, code: 'ACCESS_DENIED', message: 'Only the Principal can resend sign-in credentials.' });
    return null;
  }
  return user;
}

/**
 * Issue a fresh temporary password for a teacher or student of this workspace and
 * deliver it the way account creation does: emailed when mail is configured, otherwise
 * returned once so the principal can hand it over. The same `generatedPassword` /
 * `credentialDelivery` contract as `createOrAssociateTeacher`, so the password only
 * reaches the API response as a fallback.
 */
export const resendMemberCredentials = async (req: AuthRequest, res: Response): Promise<void> => {
  const principal = await loadPrincipal(req, res);
  if (!principal) return;
  try {
    const memberId = req.params.id as string;

    const member = await prisma.user.findFirst({
      where: { id: memberId, workspaceId: principal.workspaceId!, role: { in: MEMBER_ROLES }, deletedAt: null },
      select: { id: true, name: true, email: true, role: true, status: true },
    });
    if (!member) {
      res.status(404).json({ success: false, code: 'NOT_FOUND', message: 'No teacher or student with that ID belongs to this workspace.' });
      return;
    }
    // `MEMBER_ROLES` already excludes the principal's own account, so there is no
    // self-service path through here: a principal changes their own password on the
    // settings screen.

    // Same alphabet, length and bcrypt cost as account creation, so a resent password is
    // indistinguishable from the one issued when the account was made.
    const generatedPassword = `EX-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
    const passwordHash = await bcrypt.hash(generatedPassword, 12);

    // The old password stops working the moment this is issued, so any session still
    // holding a refresh token for it is revoked too — otherwise an old device keeps
    // rotating itself a new session past a credential the principal just replaced.
    await prisma.$transaction([
      prisma.user.update({ where: { id: member.id }, data: { passwordHash, firstLogin: true } }),
      prisma.refreshToken.updateMany({
        where: { userId: member.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
      prisma.schoolLog.create({
        data: { actionType: 'credentials_resent', entityId: member.id, role: principal.role, userId: principal.id },
      }),
    ]);

    let credentialDelivery: 'email' | 'manual' = 'manual';
    if (isMailConfigured()) {
      try {
        const workspace = await prisma.workspace.findUnique({
          where: { id: principal.workspaceId! },
          select: { name: true },
        });
        await sendUserInvitationEmail({
          to: member.email,
          invitedRole: member.role.toLowerCase() === 'student' ? 'student' : 'teacher',
          invitedByName: principal.name,
          workspaceName: workspace?.name,
          temporaryPassword: generatedPassword,
        });
        credentialDelivery = 'email';
      } catch (mailError) {
        logger.error({ err: mailError }, 'Failed to email resent credentials, falling back to returning the password');
      }
    }

    res.json({
      success: true,
      data: {
        id: member.id,
        name: member.name,
        email: member.email,
        credentialDelivery,
        generatedPassword: credentialDelivery === 'manual' ? generatedPassword : undefined,
      },
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
};
