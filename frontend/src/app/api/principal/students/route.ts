import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSchoolAuth, requirePrincipal } from '@/lib/school/authz';
import { jsonOk, mapAuthzError } from '@/lib/school/http';
import { proxyToBackend } from '@/lib/school/backend-proxy';

const PRESENT = new Set(['present', 'late']);

/** Every student in the workspace, with their class and real attendance share. */
export async function GET() {
  try {
    const ctx = await requireSchoolAuth();
    requirePrincipal(ctx);

    const students = await prisma.user.findMany({
      where: { workspaceId: ctx.workspaceId, role: 'student' },
      select: {
        id: true,
        name: true,
        email: true,
        username: true,
        isActive: true,
        status: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const studentIds = students.map((s) => s.id);

    const [classLinks, attendances] = await Promise.all([
      prisma.classStudent.findMany({
        where: { studentId: { in: studentIds }, Class: { workspaceId: ctx.workspaceId } },
        select: { studentId: true, Class: { select: { id: true, name: true } } },
      }),
      prisma.attendance.findMany({
        where: { studentId: { in: studentIds } },
        select: { studentId: true, status: true },
      }),
    ]);

    const classByStudent = new Map<string, { id: string; name: string }>();
    for (const link of classLinks) classByStudent.set(link.studentId, link.Class);

    const attendanceByStudent = new Map<string, { present: number; total: number }>();
    for (const record of attendances) {
      const stats = attendanceByStudent.get(record.studentId) ?? { present: 0, total: 0 };
      stats.total += 1;
      if (PRESENT.has(record.status.toLowerCase())) stats.present += 1;
      attendanceByStudent.set(record.studentId, stats);
    }

    const data = students.map((s) => {
      const stats = attendanceByStudent.get(s.id) ?? { present: 0, total: 0 };
      return {
        id: s.id,
        name: s.name,
        email: s.email,
        username: s.username,
        isActive: s.isActive,
        status: s.status,
        createdAt: s.createdAt,
        class: classByStudent.get(s.id) ?? null,
        attendance: {
          present: stats.present,
          total: stats.total,
          // Null, not a made-up number, when the student has no attendance records yet.
          percent: stats.total > 0 ? Math.round((stats.present / stats.total) * 100) : null,
        },
      };
    });

    return jsonOk(data);
  } catch (err) {
    return mapAuthzError(err);
  }
}

/**
 * Creates a student account, or links an existing one, through the backend's
 * student directory. The backend hashes the password, creates the workspace
 * membership and emails the invitation when mail is configured — none of which
 * this route can do on its own.
 */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    mode?: 'create' | 'associate';
    uniqueId?: string;
    name?: string;
    email?: string;
    password?: string;
    classId?: string;
  };

  return proxyToBackend(req, '/api/school/students-directory', {
    method: 'POST',
    body: {
      mode: body.mode ?? 'create',
      uniqueId: body.uniqueId,
      name: body.name,
      email: body.email,
      password: body.password,
      classId: body.classId,
    },
  });
}
