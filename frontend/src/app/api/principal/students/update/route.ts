import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSchoolAuth, requirePrincipal } from '@/lib/school/authz';
import { jsonOk, jsonError, mapAuthzError } from '@/lib/school/http';

export async function PATCH(req: NextRequest) {
  try {
    const ctx = await requireSchoolAuth();
    requirePrincipal(ctx);

    const body = (await req.json()) as {
      studentId: string;
      action: 'toggle_status' | 'update_profile' | 'transfer_class';
      isActive?: boolean;
      name?: string;
      email?: string;
      phone?: string;
      targetClassId?: string | null;
    };

    const { studentId, action } = body;
    if (!studentId) return jsonError('BAD_REQUEST', 'studentId is required');

    const student = await prisma.user.findFirst({
      where: { id: studentId, workspaceId: ctx.workspaceId, role: 'student' },
      select: { id: true, isActive: true },
    });
    if (!student) return jsonError('NOT_FOUND', 'Student not found', 404);

    if (action === 'toggle_status') {
      const nextActive = typeof body.isActive === 'boolean' ? body.isActive : !student.isActive;
      const updated = await prisma.user.update({
        where: { id: studentId },
        data: { isActive: nextActive, status: nextActive ? 'ACTIVE' : 'INACTIVE' },
        select: { id: true, isActive: true, status: true },
      });

      await prisma.schoolLog.create({
        data: {
          actionType: nextActive ? 'student_activated' : 'student_deactivated',
          entityId: studentId,
          role: ctx.role,
          userId: ctx.userId,
        },
      });

      return jsonOk(updated);
    }

    if (action === 'transfer_class') {
      const targetClassId = body.targetClassId || null;

      let nextClass: { id: string; name: string } | null = null;
      if (targetClassId) {
        const target = await prisma.class.findFirst({
          where: { id: targetClassId, workspaceId: ctx.workspaceId },
          select: { id: true, name: true },
        });
        if (!target) return jsonError('BAD_REQUEST', 'That class is not part of this workspace');
        nextClass = target;
      }

      // One transaction so a student is never left without a class because the
      // second write failed after the first one removed the old membership.
      await prisma.$transaction([
        prisma.classStudent.deleteMany({ where: { studentId, Class: { workspaceId: ctx.workspaceId } } }),
        ...(nextClass ? [prisma.classStudent.create({ data: { classId: nextClass.id, studentId } })] : []),
      ]);

      await prisma.schoolLog.create({
        data: { actionType: 'student_transferred', entityId: studentId, role: ctx.role, userId: ctx.userId },
      });

      return jsonOk({ id: studentId, class: nextClass });
    }

    if (action === 'update_profile') {
      const name = (body.name || '').trim();
      const email = (body.email || '').trim().toLowerCase();
      if (!name || !email) return jsonError('BAD_REQUEST', 'Name and email are required');

      const emailOwner = await prisma.user.findUnique({ where: { email }, select: { id: true } });
      if (emailOwner && emailOwner.id !== studentId) {
        return jsonError('BAD_REQUEST', 'Another account already uses that email address');
      }

      const updated = await prisma.user.update({
        where: { id: studentId },
        data: { name, email },
        select: { id: true, name: true, email: true },
      });

      // The phone number lives in the student's workspace profile — the same
      // place the student's own profile screen reads and writes it.
      let phone: string | null = null;
      if (body.phone !== undefined) {
        const existing = await prisma.studentWorkspaceProfile.findUnique({
          where: { userId_workspaceId: { userId: studentId, workspaceId: ctx.workspaceId } },
          select: { metadata: true },
        });
        const metadata = (existing?.metadata ?? {}) as Record<string, unknown>;
        phone = body.phone.trim() || null;
        const nextMetadata = { ...metadata, mobileNumber: phone };
        await prisma.studentWorkspaceProfile.upsert({
          where: { userId_workspaceId: { userId: studentId, workspaceId: ctx.workspaceId } },
          update: { metadata: nextMetadata },
          create: { userId: studentId, workspaceId: ctx.workspaceId, metadata: nextMetadata },
        });
      }

      await prisma.schoolLog.create({
        data: { actionType: 'student_profile_updated', entityId: studentId, role: ctx.role, userId: ctx.userId },
      });

      return jsonOk({ ...updated, phone });
    }

    return jsonError('BAD_REQUEST', 'Unknown action');
  } catch (err) {
    return mapAuthzError(err);
  }
}
