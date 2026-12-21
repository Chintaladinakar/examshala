import { prisma } from '@/lib/prisma';
import { jsonOk, mapAuthzError } from '@/lib/school/http';
import { requireSchoolAuth, requireTeacherOrPrincipal } from '@/lib/school/authz';

export const dynamic = 'force-dynamic';

/**
 * GET /api/tutor/results
 *
 * Recorded results for the students a teacher actually teaches (a principal
 * sees every class in the workspace). Results are additionally scoped to this
 * workspace, so a student who has since joined another institution does not
 * carry their old results into this one; rows written before the column
 * existed have no workspace and stay visible to the class that owns them.
 */
export async function GET() {
  try {
    const ctx = await requireSchoolAuth();
    const { isTeacher, isPrincipal } = requireTeacherOrPrincipal(ctx);

    let classWhere: { workspaceId: string; id?: { in: string[] } } = { workspaceId: ctx.workspaceId };
    if (isTeacher && !isPrincipal) {
      const teacherLinks = await prisma.classTeacher.findMany({
        where: { teacherId: ctx.userId, Class: { workspaceId: ctx.workspaceId } },
        select: { classId: true },
      });
      classWhere = {
        workspaceId: ctx.workspaceId,
        id: { in: teacherLinks.map((t) => t.classId) },
      };
    }

    const classes = await prisma.class.findMany({ where: classWhere, select: { id: true } });
    const classIds = classes.map((c) => c.id);

    const classStudents = await prisma.classStudent.findMany({
      where: { classId: { in: classIds } },
      select: { studentId: true },
    });
    const studentIds = Array.from(new Set(classStudents.map((cs) => cs.studentId)));

    const results = await prisma.result.findMany({
      where: {
        studentId: { in: studentIds },
        OR: [{ workspaceId: ctx.workspaceId }, { workspaceId: null }],
      },
      select: {
        id: true,
        examId: true,
        subject: true,
        score: true,
        totalMarks: true,
        percentage: true,
        grade: true,
        status: true,
        feedback: true,
        timeTaken: true,
        createdAt: true,
        student: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return jsonOk(results);
  } catch (err) {
    return mapAuthzError(err);
  }
}
