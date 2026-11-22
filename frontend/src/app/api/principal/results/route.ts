import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSchoolAuth, requirePrincipal } from '@/lib/school/authz';
import { jsonOk, mapAuthzError } from '@/lib/school/http';

/**
 * Institution-wide exam results, filtered by class, subject or one exam.
 *
 * Counted from `ExamAttempt` rows that have been marked (a percentage), the
 * same set `GET /api/exams/:id/results` reports per exam. The backend's
 * `/api/exams/institution-summary` returns one unfiltered roll-up with no
 * per-exam rows and no score spread, which is why this screen reads the
 * attempts itself.
 *
 * A pass rate only means something where the exam has a pass mark, so it is
 * reported with the number of attempts it was measured over.
 */

const GRADED_STATUSES = ['submitted', 'auto_submitted', 'evaluated'];

const BANDS = [
  { label: '0–20', min: 0, max: 20 },
  { label: '21–40', min: 20, max: 40 },
  { label: '41–60', min: 40, max: 60 },
  { label: '61–80', min: 60, max: 80 },
  { label: '81–100', min: 80, max: Infinity },
];

const NO_SUBJECT = 'No subject';

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function average(values: number[]): number | null {
  if (values.length === 0) return null;
  return round1(values.reduce((sum, v) => sum + v, 0) / values.length);
}

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireSchoolAuth();
    requirePrincipal(ctx);

    const params = req.nextUrl.searchParams;
    const classId = params.get('classId') || null;
    const subject = params.get('subject') || null;
    const examId = params.get('examId') || null;

    const exams = await prisma.exam.findMany({
      where: { workspaceId: ctx.workspaceId },
      select: {
        id: true,
        title: true,
        subject: true,
        status: true,
        reviewStatus: true,
        classId: true,
        passingPercentage: true,
        scheduledStart: true,
        scheduledEnd: true,
        createdAt: true,
        Class: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const filterOptions = {
      classes: Array.from(
        new Map(exams.filter((e) => e.Class).map((e) => [e.Class!.id, { id: e.Class!.id, name: e.Class!.name }])).values()
      ).sort((a, b) => a.name.localeCompare(b.name)),
      subjects: Array.from(new Set(exams.map((e) => e.subject).filter((s): s is string => !!s && s.trim() !== ''))).sort(
        (a, b) => a.localeCompare(b)
      ),
      exams: exams.map((e) => ({
        id: e.id,
        title: e.title,
        classId: e.classId,
        subject: e.subject,
        status: e.status,
      })),
    };

    const selected = exams.filter(
      (e) =>
        (!classId || e.classId === classId) &&
        (!subject || (e.subject ?? '') === subject) &&
        (!examId || e.id === examId)
    );

    const examById = new Map(selected.map((e) => [e.id, e]));
    const attempts =
      selected.length > 0
        ? await prisma.examAttempt.findMany({
            where: {
              examId: { in: selected.map((e) => e.id) },
              status: { in: GRADED_STATUSES },
              percentage: { not: null },
            },
            select: {
              id: true,
              examId: true,
              studentId: true,
              score: true,
              totalMarks: true,
              percentage: true,
              submittedAt: true,
              Student: { select: { id: true, name: true } },
            },
            orderBy: { percentage: 'desc' },
          })
        : [];

    const percentages = attempts.map((a) => a.percentage ?? 0);

    // Pass rate, over the attempts whose exam actually sets a pass mark.
    let passMeasured = 0;
    let passed = 0;
    for (const a of attempts) {
      const mark = examById.get(a.examId)?.passingPercentage;
      if (mark == null) continue;
      passMeasured += 1;
      if ((a.percentage ?? 0) >= mark) passed += 1;
    }

    const byClass = new Map<string, { className: string; exams: Set<string>; values: number[] }>();
    const bySubject = new Map<string, { exams: Set<string>; values: number[] }>();
    const byExam = new Map<string, number[]>();

    for (const a of attempts) {
      const exam = examById.get(a.examId);
      if (!exam) continue;
      const pct = a.percentage ?? 0;

      const classKey = exam.classId;
      const classEntry = byClass.get(classKey) ?? {
        className: exam.Class?.name ?? 'Unassigned class',
        exams: new Set<string>(),
        values: [],
      };
      classEntry.exams.add(exam.id);
      classEntry.values.push(pct);
      byClass.set(classKey, classEntry);

      const subjectKey = exam.subject?.trim() || NO_SUBJECT;
      const subjectEntry = bySubject.get(subjectKey) ?? { exams: new Set<string>(), values: [] };
      subjectEntry.exams.add(exam.id);
      subjectEntry.values.push(pct);
      bySubject.set(subjectKey, subjectEntry);

      byExam.set(exam.id, [...(byExam.get(exam.id) ?? []), pct]);
    }

    return jsonOk({
      asOf: new Date().toISOString(),
      filters: filterOptions,
      summary: {
        exams: selected.length,
        publishedExams: selected.filter((e) => e.status === 'published').length,
        pendingReview: selected.filter((e) => e.reviewStatus === 'pending').length,
        attempts: attempts.length,
        students: new Set(attempts.map((a) => a.studentId)).size,
        averagePercentage: average(percentages),
        passRate: passMeasured > 0 ? round1((passed / passMeasured) * 100) : null,
        passMeasuredOn: passMeasured,
      },
      distribution: BANDS.map((band) => ({
        label: band.label,
        count: percentages.filter((p) => p >= band.min && (band.max === Infinity ? true : p < band.max)).length,
      })),
      byClass: Array.from(byClass.entries())
        .map(([id, v]) => ({
          classId: id,
          className: v.className,
          exams: v.exams.size,
          attempts: v.values.length,
          averagePercentage: average(v.values),
        }))
        .sort((a, b) => (b.averagePercentage ?? 0) - (a.averagePercentage ?? 0)),
      bySubject: Array.from(bySubject.entries())
        .map(([subjectName, v]) => ({
          subject: subjectName,
          exams: v.exams.size,
          attempts: v.values.length,
          averagePercentage: average(v.values),
        }))
        .sort((a, b) => (b.averagePercentage ?? 0) - (a.averagePercentage ?? 0)),
      byExam: selected.map((e) => {
        const values = byExam.get(e.id) ?? [];
        return {
          id: e.id,
          title: e.title,
          classId: e.classId,
          className: e.Class?.name ?? null,
          subject: e.subject,
          status: e.status,
          reviewStatus: e.reviewStatus,
          scheduledStart: e.scheduledStart,
          scheduledEnd: e.scheduledEnd,
          passingPercentage: e.passingPercentage,
          attempts: values.length,
          averagePercentage: average(values),
          highestPercentage: values.length > 0 ? round1(Math.max(...values)) : null,
          lowestPercentage: values.length > 0 ? round1(Math.min(...values)) : null,
        };
      }),
      topPerformers: attempts.slice(0, 10).map((a) => ({
        attemptId: a.id,
        studentId: a.studentId,
        studentName: a.Student.name,
        examId: a.examId,
        examTitle: examById.get(a.examId)?.title ?? null,
        className: examById.get(a.examId)?.Class?.name ?? null,
        score: a.score,
        totalMarks: a.totalMarks,
        percentage: a.percentage,
      })),
    });
  } catch (err) {
    return mapAuthzError(err);
  }
}
