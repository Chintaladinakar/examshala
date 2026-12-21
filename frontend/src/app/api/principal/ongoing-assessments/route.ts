import { prisma } from '@/lib/prisma';
import { requireSchoolAuth, requirePrincipal } from '@/lib/school/authz';
import { jsonOk, mapAuthzError } from '@/lib/school/http';

/**
 * What is running across the institution right now.
 *
 * Reads the exam engine (`Exam` + `ExamAttempt`), which is where live attempts,
 * autosave and violations actually live. Phases are derived from the published
 * status and the schedule window exactly as `startAttempt` enforces them:
 * an exam with no window is open as soon as it is published.
 *
 * Every number here is counted from rows; nothing is estimated.
 */

const SUBMITTED = new Set(['submitted', 'auto_submitted', 'evaluated']);

/** Exams that closed longer ago than this drop off the screen. */
const RECENT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

type Phase = 'live' | 'scheduled' | 'closed';

function phaseOf(start: Date | null, end: Date | null, now: number): Phase {
  if (start && start.getTime() > now) return 'scheduled';
  if (end && end.getTime() < now) return 'closed';
  return 'live';
}

export async function GET() {
  try {
    const ctx = await requireSchoolAuth();
    requirePrincipal(ctx);

    const now = new Date();
    const nowMs = now.getTime();
    const since = new Date(nowMs - RECENT_WINDOW_MS);

    const exams = await prisma.exam.findMany({
      where: {
        workspaceId: ctx.workspaceId,
        status: 'published',
        OR: [
          { scheduledEnd: null },
          { scheduledEnd: { gte: since } },
          // An attempt still open past the window stays visible either way.
          { attempts: { some: { status: 'in_progress' } } },
        ],
      },
      select: {
        id: true,
        title: true,
        subject: true,
        examType: true,
        durationMinutes: true,
        passingPercentage: true,
        scheduledStart: true,
        scheduledEnd: true,
        classId: true,
        Class: { select: { id: true, name: true } },
        CreatedBy: { select: { id: true, name: true } },
        _count: { select: { examQuestions: true } },
        attempts: {
          select: {
            id: true,
            studentId: true,
            status: true,
            startedAt: true,
            submittedAt: true,
            violationCount: true,
            score: true,
            totalMarks: true,
            percentage: true,
            Student: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { scheduledStart: 'asc' },
    });

    // Class sizes, so "not started" is a count and not a guess.
    const classIds = Array.from(new Set(exams.map((e) => e.classId)));
    const memberships = classIds.length
      ? await prisma.classStudent.findMany({ where: { classId: { in: classIds } }, select: { classId: true } })
      : [];
    const enrolledByClass = new Map<string, number>();
    for (const m of memberships) enrolledByClass.set(m.classId, (enrolledByClass.get(m.classId) ?? 0) + 1);

    const data = exams.map((exam) => {
      const durationSeconds = exam.durationMinutes * 60;

      const attempts = exam.attempts
        .map((a) => {
          const startedMs = a.startedAt ? a.startedAt.getTime() : null;
          const live = a.status === 'in_progress';
          const elapsedSeconds = startedMs !== null ? Math.max(0, Math.floor((nowMs - startedMs) / 1000)) : null;
          return {
            id: a.id,
            studentId: a.studentId,
            studentName: a.Student.name,
            status: a.status,
            startedAt: a.startedAt,
            submittedAt: a.submittedAt,
            violationCount: a.violationCount,
            score: a.score,
            totalMarks: a.totalMarks,
            percentage: a.percentage,
            elapsedSeconds,
            // Mirrors the countdown the attempt runner shows the student.
            timeLeftSeconds:
              live && elapsedSeconds !== null ? Math.max(0, durationSeconds - elapsedSeconds) : null,
          };
        })
        .sort((a, b) => {
          const rank = (s: string) => (s === 'in_progress' ? 0 : 1);
          if (rank(a.status) !== rank(b.status)) return rank(a.status) - rank(b.status);
          const at = a.submittedAt?.getTime() ?? a.startedAt?.getTime() ?? 0;
          const bt = b.submittedAt?.getTime() ?? b.startedAt?.getTime() ?? 0;
          return bt - at;
        });

      const inProgress = attempts.filter((a) => a.status === 'in_progress').length;
      const submitted = attempts.filter((a) => SUBMITTED.has(a.status)).length;
      const enrolled = enrolledByClass.get(exam.classId) ?? 0;
      const graded = attempts.filter((a) => a.percentage !== null);

      return {
        id: exam.id,
        title: exam.title,
        subject: exam.subject,
        examType: exam.examType,
        durationMinutes: exam.durationMinutes,
        passingPercentage: exam.passingPercentage,
        scheduledStart: exam.scheduledStart,
        scheduledEnd: exam.scheduledEnd,
        questionCount: exam._count.examQuestions,
        classId: exam.classId,
        className: exam.Class?.name ?? null,
        createdByName: exam.CreatedBy?.name ?? null,
        phase: phaseOf(exam.scheduledStart, exam.scheduledEnd, nowMs),
        enrolled,
        inProgress,
        submitted,
        notStarted: Math.max(0, enrolled - attempts.length),
        violations: attempts.reduce((sum, a) => sum + a.violationCount, 0),
        flagged: attempts.filter((a) => a.violationCount > 0).length,
        averagePercentage:
          graded.length > 0
            ? Math.round((graded.reduce((sum, a) => sum + (a.percentage ?? 0), 0) / graded.length) * 10) / 10
            : null,
        attempts,
      };
    });

    return jsonOk({ asOf: now.toISOString(), exams: data });
  } catch (err) {
    return mapAuthzError(err);
  }
}
