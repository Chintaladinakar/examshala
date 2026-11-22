import { NextRequest } from 'next/server';
import { cookies } from 'next/headers';
import { prisma } from '@/lib/prisma';
import { jsonOk, jsonError, mapAuthzError } from '@/lib/school/http';

/**
 * Workspace requests are the one authenticated surface that belongs to people
 * with no workspace at all, so `requireSchoolAuth` cannot gate them: it throws
 * NO_WORKSPACE for exactly these callers. This reads the same HttpOnly session
 * cookie (only ever written by POST /api/auth/session, which verifies the
 * token's HS256 signature) and loads the account directly.
 */
type Requester = { userId: string; role: string; name: string; email: string };

function decodeUserId(token: string): string | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(Buffer.from(base64, 'base64').toString('utf8')) as { userId?: string };
    return payload.userId ?? null;
  } catch {
    return null;
  }
}

async function requireRequester(): Promise<Requester> {
  const token = (await cookies()).get('session_token')?.value;
  if (!token) throw new Error('UNAUTHORIZED');

  const userId = decodeUserId(token);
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
}

/** The request payload is serialized into Workspace.createdBy as `JSON_REQ:{…}`. */
const META_PREFIX = 'JSON_REQ:';

function parseMeta(createdBy: string | null): Record<string, unknown> {
  if (!createdBy || !createdBy.startsWith(META_PREFIX)) return {};
  try {
    return JSON.parse(createdBy.slice(META_PREFIX.length)) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export async function GET() {
  try {
    const ctx = await requireRequester();

    // Every request this user has made, newest first. A request is a Workspace
    // row that is still PENDING or REJECTED; approval flips it to ACTIVE.
    const requests = await prisma.workspace.findMany({
      where: { createdBy: { startsWith: `${META_PREFIX}{"requesterId":"${ctx.userId}"` } },
      orderBy: { createdAt: 'desc' },
    });

    return jsonOk(
      requests.map((w) => ({
        ...parseMeta(w.createdBy),
        id: w.id,
        name: w.name,
        status: w.status || 'PENDING',
        createdAt: w.createdAt,
      }))
    );
  } catch (err) {
    return mapAuthzError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireRequester();

    const body = (await req.json().catch(() => ({}))) as {
      name?: string;
      institutionType?: string;
      description?: string;
      contactName?: string;
      phone?: string;
      altPhone?: string;
      email?: string;
      studentsCount?: string;
      teachersCount?: string;
      academicType?: string;
      country?: string;
      state?: string;
      city?: string;
      address?: string;
      website?: string;
      socialLinks?: Record<string, string>;
    };

    const text = (value: string | undefined, limit = 200) => (value || '').trim().slice(0, limit);

    const name = text(body.name, 120);
    const contactName = text(body.contactName, 120);
    const email = text(body.email, 160).toLowerCase();
    const phone = text(body.phone, 40);

    if (!name || !contactName || !email || !phone) {
      return jsonError('BAD_REQUEST', 'The institution name, contact person, phone number and email are all required.');
    }

    // 1. One active workspace per institution name.
    const existingActive = await prisma.workspace.findFirst({ where: { name, status: 'ACTIVE' } });
    if (existingActive) {
      return jsonError('BAD_REQUEST', 'A workspace with this institution name already exists.');
    }

    // 2. One request in review per user.
    const userRequests = await prisma.workspace.findMany({
      where: { createdBy: { startsWith: `${META_PREFIX}{"requesterId":"${ctx.userId}"` } },
      select: { status: true },
    });
    if (userRequests.some((w) => w.status === 'PENDING')) {
      return jsonError(
        'BAD_REQUEST',
        'You already have a workspace request in review. You can follow it on the request status screen.'
      );
    }

    const metaData = {
      requesterId: ctx.userId,
      requesterName: ctx.name || ctx.email,
      institutionType: text(body.institutionType, 60),
      description: text(body.description, 300),
      contactName,
      phone,
      altPhone: text(body.altPhone, 40),
      email,
      studentsCount: text(body.studentsCount, 20),
      teachersCount: text(body.teachersCount, 20),
      academicType: text(body.academicType, 20),
      country: text(body.country, 60),
      state: text(body.state, 60),
      city: text(body.city, 60),
      address: text(body.address, 240),
      website: text(body.website, 160),
      socialLinks: body.socialLinks || {},
      rejectionReason: '',
    };

    /**
     * A short, readable workspace id (ES-XXXXX) rather than a UUID: principals
     * read it out and type it, and it keeps database keys out of the UI.
     */
    const generateWorkspaceId = async (): Promise<string> => {
      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      for (let attempt = 0; attempt < 50; attempt++) {
        let code = 'ES-';
        for (let i = 0; i < 5; i++) code += chars.charAt(Math.floor(Math.random() * chars.length));
        const existing = await prisma.workspace.findUnique({ where: { id: code } });
        if (!existing) return code;
      }
      return `ES-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
    };

    const workspace = await prisma.workspace.create({
      data: {
        id: await generateWorkspaceId(),
        name,
        status: 'PENDING',
        createdBy: `${META_PREFIX}${JSON.stringify(metaData)}`,
      },
    });

    await prisma.schoolLog.create({
      data: {
        actionType: 'workspace_request_submitted',
        entityId: workspace.id,
        role: ctx.role,
        userId: ctx.userId,
      },
    });

    // Tell the platform admins there is something to review.
    const platformAdmins = await prisma.user.findMany({ where: { role: 'ORG_ADMIN' }, select: { id: true } });
    if (platformAdmins.length > 0) {
      await prisma.notification.createMany({
        data: platformAdmins.map((admin) => ({
          userId: admin.id,
          type: 'workspace_request_submitted',
          title: 'New workspace request',
          message: `${name} asked for a workspace. It is waiting for review.`,
          isRead: false,
        })),
        skipDuplicates: true,
      });
    }

    return jsonOk(
      {
        ...metaData,
        id: workspace.id,
        name: workspace.name,
        status: workspace.status,
        createdAt: workspace.createdAt,
      },
      { status: 201 }
    );
  } catch (err) {
    return mapAuthzError(err);
  }
}
