import { NextRequest } from 'next/server';
import type { PrismaPromise } from '../../../../generated/prisma';
import { prisma } from '@/lib/prisma';
import { requirePrincipal, requireSchoolAuth } from '@/lib/school/authz';
import { jsonError, jsonOk, mapAuthzError } from '@/lib/school/http';

/**
 * Replaces the student and/or teacher list of one class.
 *
 * A list that is present in the body always wins, including an empty one: that
 * is how the last member is removed. A list that is absent is left untouched.
 */
export async function PATCH(req: NextRequest) {
  try {
    const ctx = await requireSchoolAuth();
    requirePrincipal(ctx);

    const body = (await req.json().catch(() => ({}))) as {
      classId?: string;
      studentIds?: string[];
      teacherIds?: string[];
    };

    const classId = (body.classId || '').trim();
    if (!classId) return jsonError('BAD_REQUEST', 'classId required', 400);

    const klass = await prisma.class.findFirst({
      where: { id: classId, workspaceId: ctx.workspaceId },
      select: { id: true },
    });
    if (!klass) return jsonError('NOT_FOUND', 'Class not found', 404);

    const writes: PrismaPromise<unknown>[] = [];

    if (Array.isArray(body.studentIds)) {
      const students = body.studentIds.length
        ? await prisma.user.findMany({
            where: {
              id: { in: body.studentIds },
              workspaceId: ctx.workspaceId,
              role: { equals: 'student', mode: 'insensitive' },
            },
            select: { id: true },
          })
        : [];
      writes.push(prisma.classStudent.deleteMany({ where: { classId: klass.id } }));
      if (students.length) {
        writes.push(
          prisma.classStudent.createMany({
            data: students.map((s: { id: string }) => ({ classId: klass.id, studentId: s.id })),
            skipDuplicates: true,
          })
        );
      }
    }

    if (Array.isArray(body.teacherIds)) {
      const teachers = body.teacherIds.length
        ? await prisma.user.findMany({
            where: {
              id: { in: body.teacherIds },
              workspaceId: ctx.workspaceId,
              role: { equals: 'teacher', mode: 'insensitive' },
            },
            select: { id: true },
          })
        : [];
      writes.push(prisma.classTeacher.deleteMany({ where: { classId: klass.id } }));
      if (teachers.length) {
        writes.push(
          prisma.classTeacher.createMany({
            data: teachers.map((t: { id: string }) => ({ classId: klass.id, teacherId: t.id })),
            skipDuplicates: true,
          })
        );
      }
    }

    if (writes.length === 0) {
      return jsonError('BAD_REQUEST', 'studentIds or teacherIds required', 400);
    }

    await prisma.$transaction(writes);
    await prisma.schoolLog.create({
      data: {
        actionType: 'class_assignments_updated',
        entityId: klass.id,
        role: ctx.role,
        userId: ctx.userId,
      },
    });

    return jsonOk({ classId: klass.id });
  } catch (err) {
    return mapAuthzError(err);
  }
}
