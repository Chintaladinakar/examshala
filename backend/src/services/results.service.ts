import prisma from '../lib/prisma';

/**
 * Student-facing results.
 *
 * Everything here is derived from stored rows. Earlier versions of this file
 * wrote five invented results into the database for any student who had none,
 * mapped exam titles from a hard-coded subject lookup, and returned a fixed
 * table of accuracy, percentile and "insights" keyed on the subject name. A
 * student with no exams saw a full transcript of results they never sat, and a
 * real result was decorated with analytics belonging to nobody. None of that is
 * recoverable from the data, so none of it is reported: a student with no
 * results gets an empty list, and peer statistics are computed from the other
 * stored results for the same exam or omitted.
 */

type PeerStats = {
  classAverage: number;
  topperScore: number;
  rank: number;
  cohortSize: number;
  percentile: number;
};

/** Peer comparison across every stored result for one exam. */
async function peerStatsFor(examId: string, percentage: number): Promise<PeerStats | null> {
  const peers = await prisma.result.findMany({
    where: { examId },
    select: { percentage: true },
  });
  if (peers.length < 2) return null;

  const values = peers.map((p) => p.percentage);
  const total = values.reduce((sum, v) => sum + v, 0);
  const better = values.filter((v) => v > percentage).length;
  const atOrBelow = values.filter((v) => v <= percentage).length;

  return {
    classAverage: Math.round((total / values.length) * 10) / 10,
    topperScore: Math.round(Math.max(...values) * 10) / 10,
    rank: better + 1,
    cohortSize: values.length,
    percentile: Math.round((atOrBelow / values.length) * 100),
  };
}

/** Resolves real exam titles for the given exam ids. */
async function examTitles(examIds: string[]): Promise<Map<string, string>> {
  const ids = [...new Set(examIds)].filter(Boolean);
  if (ids.length === 0) return new Map();
  const exams = await prisma.exam.findMany({
    where: { id: { in: ids } },
    select: { id: true, title: true },
  });
  return new Map(exams.map((e) => [e.id, e.title]));
}

export const getStudentResults = async (studentId: string, workspaceIdContext?: string) => {
  const results = await prisma.result.findMany({
    where: {
      studentId,
      ...(workspaceIdContext ? { workspaceId: workspaceIdContext } : {}),
    },
    orderBy: { createdAt: 'desc' },
  });

  const titles = await examTitles(results.map((r) => r.examId));

  return results.map((r) => ({
    id: r.id,
    examId: r.examId,
    // Falls back to the subject when the exam row is gone; never invented.
    title: titles.get(r.examId) ?? r.subject,
    subject: r.subject,
    score: r.score,
    totalMarks: r.totalMarks,
    percentage: r.percentage,
    grade: r.grade,
    rank: r.rank,
    status: r.status,
    feedback: r.feedback,
    timeTaken: r.timeTaken,
    createdAt: r.createdAt,
  }));
};

export const getStudentResultById = async (studentId: string, resultId: string) => {
  const result = await prisma.result.findFirst({
    where: { id: resultId, studentId },
  });

  if (!result) {
    throw new Error('Result not found or unauthorized');
  }

  const [titles, peers] = await Promise.all([
    examTitles([result.examId]),
    peerStatsFor(result.examId, result.percentage),
  ]);

  // Per-question breakdown, only when the attempt that produced it still exists.
  const attempt = await prisma.examAttempt.findFirst({
    where: { examId: result.examId, studentId },
    select: {
      violationCount: true,
      submittedAt: true,
      answers: {
        select: {
          id: true,
          questionId: true,
          isCorrect: true,
          marksAwarded: true,
          markedForReview: true,
        },
      },
    },
  });

  let breakdown: { correct: number; incorrect: number; pendingReview: number; answered: number } | null = null;
  if (attempt) {
    const answers = attempt.answers;
    breakdown = {
      correct: answers.filter((a) => a.isCorrect === true).length,
      incorrect: answers.filter((a) => a.isCorrect === false).length,
      // Written answers a teacher has not scored yet.
      pendingReview: answers.filter((a) => a.isCorrect === null).length,
      answered: answers.length,
    };
  }

  return {
    id: result.id,
    examId: result.examId,
    title: titles.get(result.examId) ?? result.subject,
    subject: result.subject,
    score: result.score,
    totalMarks: result.totalMarks,
    percentage: result.percentage,
    grade: result.grade,
    // The stored rank wins; otherwise the rank computed across stored results.
    rank: result.rank ?? peers?.rank ?? null,
    status: result.status,
    feedback: result.feedback,
    timeTaken: result.timeTaken,
    createdAt: result.createdAt,
    submittedAt: attempt?.submittedAt ?? null,
    violationCount: attempt?.violationCount ?? null,
    // Null when the cohort is too small to say anything; the client shows nothing.
    peers,
    breakdown,
  };
};
