import { prisma } from '@/lib/prisma';

/**
 * A student's results come from two places in this database:
 *
 * - `ExamAttempt`: a real sitting of an `Exam` built in the question bank. The
 *   attempt carries the score, total marks and percentage, and its answers can
 *   be replayed question by question. This is the live assessment loop.
 * - `Result`: a flat, per-subject record row written by the legacy test pages
 *   (`POST /api/results`). It has a grade, a rank and tutor feedback but no
 *   questions.
 *
 * Both are the student's own data, so the student screens read a single merged
 * list. Nothing here invents a value: every field is either stored or derived
 * from stored rows (time taken from the attempt timestamps, rank and cohort
 * average from the other attempts at the same exam).
 */

export type StudentResultSource = 'exam' | 'record';

export type StudentResult = {
  id: string;
  source: StudentResultSource;
  title: string;
  subject: string | null;
  className: string | null;
  score: number | null;
  totalMarks: number | null;
  percentage: number | null;
  grade: string | null;
  /** Raw status string; the UI maps it through `StatusBadge`. */
  status: string;
  rank: number | null;
  feedback: string | null;
  timeTakenMinutes: number | null;
  completedAt: string | null;
};

export type StudentResultQuestion = {
  id: string;
  order: number;
  questionText: string;
  type: string;
  marks: number;
  marksAwarded: number | null;
  isCorrect: boolean | null;
  yourAnswer: string | null;
};

export type StudentResultDetail = StudentResult & {
  examId: string | null;
  startedAt: string | null;
  passingPercentage: number | null;
  passed: boolean | null;
  /** Number of graded attempts at the same exam, including this one. */
  cohortSize: number | null;
  cohortAverage: number | null;
  violationCount: number | null;
  /** Per-question review; null when the source has no question-level data. */
  questions: StudentResultQuestion[] | null;
};

export type StudentResultsSummary = {
  examsCompleted: number;
  averageScore: number | null;
  highestScore: number | null;
  currentRank: number | null;
};

/** Attempt states that count as a finished sitting. `in_progress` never does. */
const FINISHED_ATTEMPT_STATUSES = ['submitted', 'auto_submitted', 'evaluated'];

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function minutesBetween(start: Date | null, end: Date | null): number | null {
  if (!start || !end) return null;
  const minutes = Math.round((end.getTime() - start.getTime()) / 60000);
  return minutes >= 0 ? minutes : null;
}

/** Renders a stored answer (JSON of varying shape) as readable text. */
function answerToText(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') return value.trim() || null;
  if (typeof value === 'number') return String(value);
  if (typeof value === 'boolean') return value ? 'True' : 'False';
  if (Array.isArray(value)) {
    const parts = value.map((v) => answerToText(v)).filter((v): v is string => !!v);
    return parts.length ? parts.join(', ') : null;
  }
  try {
    return JSON.stringify(value);
  } catch {
    return null;
  }
}

function resultWhere(userId: string, workspaceId?: string) {
  // Legacy rows were written before results were workspace-stamped, so a null
  // workspace still belongs to this student and stays visible.
  return workspaceId
    ? { studentId: userId, OR: [{ workspaceId }, { workspaceId: null }] }
    : { studentId: userId };
}

function attemptWhere(userId: string, workspaceId?: string) {
  return {
    studentId: userId,
    status: { in: FINISHED_ATTEMPT_STATUSES },
    ...(workspaceId ? { Exam: { workspaceId } } : {}),
  };
}

/**
 * Rank of each attempt within its exam, counting only finished attempts.
 * Returns ranks only for exams where more than one student has finished, so a
 * student never sees "rank 1 of 1" presented as a standing.
 */
async function rankByAttemptId(examIds: string[]): Promise<Map<string, { rank: number; cohortSize: number; cohortAverage: number | null }>> {
  const out = new Map<string, { rank: number; cohortSize: number; cohortAverage: number | null }>();
  if (examIds.length === 0) return out;

  const peers = await prisma.examAttempt.findMany({
    where: { examId: { in: examIds }, status: { in: FINISHED_ATTEMPT_STATUSES } },
    select: { id: true, examId: true, percentage: true },
  });

  const byExam = new Map<string, typeof peers>();
  for (const p of peers) {
    const list = byExam.get(p.examId) ?? [];
    list.push(p);
    byExam.set(p.examId, list);
  }

  for (const [, list] of byExam) {
    const scored = list.filter((p) => p.percentage !== null);
    if (scored.length < 2) continue;
    const average = round1(scored.reduce((sum, p) => sum + (p.percentage ?? 0), 0) / scored.length);
    for (const p of scored) {
      const better = scored.filter((o) => (o.percentage ?? 0) > (p.percentage ?? 0)).length;
      out.set(p.id, { rank: better + 1, cohortSize: scored.length, cohortAverage: average });
    }
  }
  return out;
}

/** Titles for `Result.examId` values that point at a real exam. */
async function examTitles(examIds: string[]): Promise<Map<string, { title: string; subject: string | null }>> {
  const ids = examIds.filter(Boolean);
  if (ids.length === 0) return new Map();
  const exams = await prisma.exam.findMany({
    where: { id: { in: ids } },
    select: { id: true, title: true, subject: true },
  });
  return new Map(exams.map((e) => [e.id, { title: e.title, subject: e.subject }]));
}

/**
 * Every finished result for one student, newest first. Exam attempts and
 * legacy result records merged into one shape.
 */
export async function getStudentResults(userId: string, workspaceId?: string): Promise<StudentResult[]> {
  const [attempts, records] = await Promise.all([
    prisma.examAttempt.findMany({
      where: attemptWhere(userId, workspaceId),
      select: {
        id: true,
        examId: true,
        status: true,
        score: true,
        totalMarks: true,
        percentage: true,
        startedAt: true,
        submittedAt: true,
        createdAt: true,
        Exam: { select: { title: true, subject: true, Class: { select: { name: true } } } },
      },
      orderBy: { submittedAt: 'desc' },
    }),
    prisma.result.findMany({
      where: resultWhere(userId, workspaceId),
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  const [ranks, titles] = await Promise.all([
    rankByAttemptId(attempts.map((a) => a.examId)),
    examTitles(records.map((r) => r.examId)),
  ]);

  // A published result record usually mirrors the attempt it was graded from.
  // Fold the two into one row rather than listing the same sitting twice.
  const recordByExam = new Map(records.map((r) => [r.examId, r]));
  const attemptedExamIds = new Set(attempts.map((a) => a.examId));

  const fromAttempts: StudentResult[] = attempts.map((a) => {
    const record = recordByExam.get(a.examId);
    return {
      id: a.id,
      source: 'exam',
      title: a.Exam.title,
      subject: a.Exam.subject,
      className: a.Exam.Class?.name ?? null,
      score: a.score,
      totalMarks: a.totalMarks,
      percentage: a.percentage,
      grade: record?.grade ?? null,
      status: a.status,
      rank: ranks.get(a.id)?.rank ?? record?.rank ?? null,
      feedback: record?.feedback ?? null,
      timeTakenMinutes: minutesBetween(a.startedAt, a.submittedAt) ?? record?.timeTaken ?? null,
      completedAt: (a.submittedAt ?? a.createdAt).toISOString(),
    };
  });

  const fromRecords: StudentResult[] = records.filter((r) => !attemptedExamIds.has(r.examId)).map((r) => ({
    id: r.id,
    source: 'record',
    title: titles.get(r.examId)?.title ?? r.subject,
    subject: r.subject,
    className: null,
    score: r.score,
    totalMarks: r.totalMarks,
    percentage: r.percentage,
    grade: r.grade,
    status: r.status,
    rank: r.rank,
    feedback: r.feedback,
    timeTakenMinutes: r.timeTaken,
    completedAt: r.createdAt.toISOString(),
  }));

  return [...fromAttempts, ...fromRecords].sort((a, b) => {
    const at = a.completedAt ? new Date(a.completedAt).getTime() : 0;
    const bt = b.completedAt ? new Date(b.completedAt).getTime() : 0;
    return bt - at;
  });
}

/**
 * One result, but only if it belongs to this student. Returns null for
 * anything else so callers can answer 404 without leaking existence.
 */
export async function getStudentResultDetail(
  userId: string,
  id: string,
  workspaceId?: string
): Promise<StudentResultDetail | null> {
  const attempt = await prisma.examAttempt.findFirst({
    where: { id, ...attemptWhere(userId, workspaceId) },
    select: {
      id: true,
      examId: true,
      status: true,
      score: true,
      totalMarks: true,
      percentage: true,
      startedAt: true,
      submittedAt: true,
      createdAt: true,
      violationCount: true,
      Exam: {
        select: {
          id: true,
          title: true,
          subject: true,
          passingPercentage: true,
          Class: { select: { name: true } },
        },
      },
    },
  });

  if (attempt) {
    const [examQuestions, answers, ranks, record] = await Promise.all([
      prisma.examQuestion.findMany({
        where: { examId: attempt.examId },
        orderBy: { order: 'asc' },
        select: {
          id: true,
          order: true,
          marks: true,
          questionId: true,
          Question: { select: { questionText: true, type: true } },
        },
      }),
      prisma.examAnswer.findMany({
        where: { attemptId: attempt.id },
        select: { questionId: true, selectedAnswer: true, isCorrect: true, marksAwarded: true },
      }),
      rankByAttemptId([attempt.examId]),
      // The published record for the same sitting, when there is one: it holds
      // the grade, the teacher's feedback and the published rank.
      prisma.result.findFirst({ where: { examId: attempt.examId, ...resultWhere(userId, workspaceId) } }),
    ]);

    const answerByQuestion = new Map(answers.map((a) => [a.questionId, a]));
    const standing = ranks.get(attempt.id) ?? null;
    const passingPercentage = attempt.Exam.passingPercentage ?? null;

    return {
      id: attempt.id,
      source: 'exam',
      examId: attempt.Exam.id,
      title: attempt.Exam.title,
      subject: attempt.Exam.subject,
      className: attempt.Exam.Class?.name ?? null,
      score: attempt.score,
      totalMarks: attempt.totalMarks,
      percentage: attempt.percentage,
      grade: record?.grade ?? null,
      status: attempt.status,
      rank: standing?.rank ?? record?.rank ?? null,
      feedback: record?.feedback ?? null,
      timeTakenMinutes: minutesBetween(attempt.startedAt, attempt.submittedAt) ?? record?.timeTaken ?? null,
      completedAt: (attempt.submittedAt ?? attempt.createdAt).toISOString(),
      startedAt: attempt.startedAt.toISOString(),
      passingPercentage,
      passed:
        passingPercentage !== null && attempt.percentage !== null
          ? attempt.percentage >= passingPercentage
          : null,
      cohortSize: standing?.cohortSize ?? null,
      cohortAverage: standing?.cohortAverage ?? null,
      violationCount: attempt.violationCount,
      questions: examQuestions.map((eq, index) => {
        const answer = answerByQuestion.get(eq.questionId);
        return {
          id: eq.id,
          order: eq.order || index + 1,
          questionText: eq.Question.questionText,
          type: eq.Question.type,
          marks: eq.marks,
          marksAwarded: answer?.marksAwarded ?? null,
          isCorrect: answer?.isCorrect ?? null,
          yourAnswer: answerToText(answer?.selectedAnswer),
        };
      }),
    };
  }

  const record = await prisma.result.findFirst({ where: { id, ...resultWhere(userId, workspaceId) } });
  if (!record) return null;

  // When the record was published from an attempt, show the attempt: same
  // marks, plus the question-by-question review.
  const sibling = await prisma.examAttempt.findFirst({
    where: { examId: record.examId, ...attemptWhere(userId, workspaceId) },
    select: { id: true },
  });
  if (sibling) return getStudentResultDetail(userId, sibling.id, workspaceId);

  const titles = await examTitles([record.examId]);
  return {
    id: record.id,
    source: 'record',
    examId: record.examId,
    title: titles.get(record.examId)?.title ?? record.subject,
    subject: record.subject,
    className: null,
    score: record.score,
    totalMarks: record.totalMarks,
    percentage: record.percentage,
    grade: record.grade,
    status: record.status,
    rank: record.rank,
    feedback: record.feedback,
    timeTakenMinutes: record.timeTaken,
    completedAt: record.createdAt.toISOString(),
    startedAt: null,
    passingPercentage: null,
    passed: null,
    cohortSize: null,
    cohortAverage: null,
    violationCount: null,
    questions: null,
  };
}

/** Figures for the student's own results. Null where there is nothing to average. */
export function summarizeResults(results: StudentResult[]): StudentResultsSummary {
  const scored = results.filter((r) => r.percentage !== null);
  const ranked = results.find((r) => r.rank !== null);
  return {
    examsCompleted: results.length,
    averageScore: scored.length ? round1(scored.reduce((sum, r) => sum + (r.percentage ?? 0), 0) / scored.length) : null,
    highestScore: scored.length ? round1(Math.max(...scored.map((r) => r.percentage ?? 0))) : null,
    currentRank: ranked?.rank ?? null,
  };
}
