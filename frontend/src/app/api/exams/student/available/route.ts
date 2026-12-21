import { NextRequest } from 'next/server';
import { proxyToBackend } from '@/lib/school/backend-proxy';

/**
 * The student's exam list.
 *
 * A plain proxy. This handler used to query `ExamQuestion` directly to add `totalMarks`
 * per exam, because the Express endpoint did not return it — a second round trip, and a
 * second place that had to agree what an exam is worth. `listAvailableExams` now sums the
 * marks alongside the rule that decides which exams this student may see, so there is
 * nothing left to enrich here.
 */
export async function GET(req: NextRequest) {
  return proxyToBackend(req, '/api/exams/student/available', { method: 'GET' });
}
