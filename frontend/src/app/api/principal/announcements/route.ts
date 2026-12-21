import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSchoolAuth, requirePrincipal, type AuthContext } from '@/lib/school/authz';
import { jsonOk, jsonError, mapAuthzError } from '@/lib/school/http';

/**
 * Announcements are `Notification` rows with `type = 'announcement'`:
 * `actionUrl` holds the author's name and `isRead` means archived, not read.
 * Publishing also fans out `system_alert` copies to the targeted roles, which is
 * what makes the notification bell ring for them (the bell query excludes
 * `type = 'announcement'`).
 *
 * The table has no column for the audience, so targeting applies at publish
 * time and is not stored on the announcement.
 */

type Audience = 'all' | 'teachers' | 'students';

const ROLES_FOR: Record<Audience, string[]> = {
  all: ['student', 'teacher', 'tutor'],
  teachers: ['teacher', 'tutor'],
  students: ['student'],
};

type Row = {
  id: string;
  title: string;
  message: string;
  actionUrl: string | null;
  createdAt: Date;
  isRead: boolean;
};

function shape(row: Row) {
  return {
    id: row.id,
    title: row.title,
    message: row.message,
    author: row.actionUrl || null,
    createdAt: row.createdAt,
    archived: row.isRead,
  };
}

/**
 * One announcement can exist as several identical rows (one per recipient, from
 * older write paths), so rows that share a title, message and timestamp collapse
 * into one entry. Writes below apply to the whole group.
 */
function dedupe(rows: Row[]): Row[] {
  const seen = new Set<string>();
  const out: Row[] = [];
  for (const row of rows) {
    const key = `${row.title}\u0000${row.message}\u0000${row.createdAt.getTime()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out;
}

const SELECT = {
  id: true,
  title: true,
  message: true,
  actionUrl: true,
  createdAt: true,
  isRead: true,
} as const;

/** The announcement `id` names, scoped to this workspace. 404 otherwise. */
async function findOwned(ctx: AuthContext, id: string) {
  return prisma.notification.findFirst({
    where: { id, workspaceId: ctx.workspaceId, type: 'announcement' },
    select: SELECT,
  });
}

/** Matches every copy of one announcement inside this workspace. */
function groupWhere(ctx: AuthContext, row: { title: string; message: string; createdAt: Date }) {
  return {
    workspaceId: ctx.workspaceId,
    type: 'announcement',
    title: row.title,
    message: row.message,
    createdAt: row.createdAt,
  };
}

export async function GET() {
  try {
    const ctx = await requireSchoolAuth();
    requirePrincipal(ctx);

    const rows = await prisma.notification.findMany({
      where: { workspaceId: ctx.workspaceId, type: 'announcement' },
      select: SELECT,
      orderBy: { createdAt: 'desc' },
    });

    return jsonOk(dedupe(rows).map(shape));
  } catch (err) {
    return mapAuthzError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireSchoolAuth();
    requirePrincipal(ctx);

    const body = (await req.json().catch(() => ({}))) as {
      title?: string;
      message?: string;
      audience?: Audience;
    };

    const title = (body.title || '').trim();
    const message = (body.message || '').trim();
    const audience: Audience = body.audience && body.audience in ROLES_FOR ? body.audience : 'all';

    if (!title || !message) {
      return jsonError('BAD_REQUEST', 'An announcement needs a title and a message.');
    }

    const author = await prisma.user.findUnique({ where: { id: ctx.userId }, select: { name: true } });

    const announcement = await prisma.notification.create({
      data: {
        userId: ctx.userId,
        workspaceId: ctx.workspaceId,
        type: 'announcement',
        title,
        message,
        actionUrl: author?.name || 'Principal',
        isRead: false,
      },
      select: SELECT,
    });

    // Copies for the audience's notification bell. The announcement row itself is
    // the one this screen lists.
    const recipients = await prisma.user.findMany({
      where: { workspaceId: ctx.workspaceId, role: { in: ROLES_FOR[audience] }, isActive: true },
      select: { id: true },
    });

    if (recipients.length > 0) {
      await prisma.notification.createMany({
        data: recipients.map((u) => ({
          userId: u.id,
          workspaceId: ctx.workspaceId,
          type: 'system_alert',
          title: `Announcement: ${title}`,
          message,
          isRead: false,
        })),
        skipDuplicates: true,
      });
    }

    await prisma.schoolLog.create({
      data: {
        actionType: 'announcement_published',
        entityId: announcement.id,
        role: ctx.role,
        userId: ctx.userId,
      },
    });

    return jsonOk({ ...shape(announcement), notified: recipients.length }, { status: 201 });
  } catch (err) {
    return mapAuthzError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const ctx = await requireSchoolAuth();
    requirePrincipal(ctx);

    const body = (await req.json().catch(() => ({}))) as {
      id?: string;
      action?: 'archive' | 'publish' | 'edit';
      title?: string;
      message?: string;
    };

    const id = (body.id || '').trim();
    if (!id) return jsonError('BAD_REQUEST', 'id is required');

    const existing = await findOwned(ctx, id);
    if (!existing) return jsonError('NOT_FOUND', 'That announcement is no longer here.', 404);

    const where = groupWhere(ctx, existing);

    if (body.action === 'archive' || body.action === 'publish') {
      const archived = body.action === 'archive';
      await prisma.notification.updateMany({ where, data: { isRead: archived } });
      return jsonOk({ ...shape(existing), archived });
    }

    if (body.action === 'edit') {
      const title = (body.title || '').trim();
      const message = (body.message || '').trim();
      if (!title || !message) {
        return jsonError('BAD_REQUEST', 'An announcement needs a title and a message.');
      }
      await prisma.notification.updateMany({ where, data: { title, message } });
      return jsonOk({ ...shape(existing), title, message });
    }

    return jsonError('BAD_REQUEST', 'action must be archive, publish or edit');
  } catch (err) {
    return mapAuthzError(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const ctx = await requireSchoolAuth();
    requirePrincipal(ctx);

    const id = req.nextUrl.searchParams.get('id');
    if (!id) return jsonError('BAD_REQUEST', 'id is required');

    const existing = await findOwned(ctx, id);
    if (!existing) return jsonError('NOT_FOUND', 'That announcement is no longer here.', 404);

    await prisma.notification.deleteMany({ where: groupWhere(ctx, existing) });

    return jsonOk({ id, deleted: true });
  } catch (err) {
    return mapAuthzError(err);
  }
}
