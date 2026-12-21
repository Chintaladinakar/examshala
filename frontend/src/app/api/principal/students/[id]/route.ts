import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSchoolAuth, requirePrincipal } from '@/lib/school/authz';
import { jsonOk, jsonError, mapAuthzError } from '@/lib/school/http';

const PRESENT = new Set(['present', 'late']);

/**
 * One student's full record for the detail sheet: contact details, class,
 * linked parents, attendance and the most recent results. Everything here is
 * read from the database — fields the workspace has never filled come back
 * null so the screen can say so.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireSchoolAuth();
    requirePrincipal(ctx);
    const { id } = await params;

    const student = await prisma.user.findFirst({
      where: { id, workspaceId: ctx.workspaceId, role: 'student' },
      select: {
        id: true,
        name: true,
        email: true,
        username: true,
        isActive: true,
        status: true,
        createdAt: true,
        firstLogin: true,
      },
    });
    if (!student) return jsonError('NOT_FOUND', 'Student not found in this workspace', 404);

    const [classLink, profile, parentLinks, attendances, results] = await Promise.all([
      prisma.classStudent.findFirst({
        where: { studentId: id, Class: { workspaceId: ctx.workspaceId } },
        select: { Class: { select: { id: true, name: true } } },
      }),
      prisma.studentWorkspaceProfile.findUnique({
        where: { userId_workspaceId: { userId: id, workspaceId: ctx.workspaceId } },
        select: { metadata: true },
      }),
      prisma.parentStudentLink.findMany({
        where: { studentId: id },
        select: {
          id: true,
          relation: true,
          status: true,
          pendingParentEmail: true,
          linkedAt: true,
          Parent: { select: { id: true, name: true, email: true } },
        },
      }),
      prisma.attendance.findMany({
        where: { studentId: id },
        select: { status: true },
      }),
      prisma.result.findMany({
        where: { studentId: id },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: {
          id: true,
          subject: true,
          score: true,
          totalMarks: true,
          percentage: true,
          grade: true,
          status: true,
          createdAt: true,
        },
      }),
    ]);

    const metadata = (profile?.metadata ?? {}) as Record<string, unknown>;
    const phone = typeof metadata.mobileNumber === 'string' && metadata.mobileNumber.trim() ? metadata.mobileNumber : null;

    let present = 0;
    for (const record of attendances) if (PRESENT.has(record.status.toLowerCase())) present += 1;

    return jsonOk({
      ...student,
      phone,
      class: classLink?.Class ?? null,
      attendance: {
        present,
        total: attendances.length,
        percent: attendances.length > 0 ? Math.round((present / attendances.length) * 100) : null,
      },
      parents: parentLinks.map((link) => ({
        id: link.id,
        relation: link.relation,
        status: link.status,
        name: link.Parent?.name ?? null,
        email: link.Parent?.email ?? link.pendingParentEmail ?? null,
        linkedAt: link.linkedAt,
      })),
      results,
    });
  } catch (err) {
    return mapAuthzError(err);
  }
}
