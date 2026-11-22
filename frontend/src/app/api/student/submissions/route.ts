import { NextRequest } from 'next/server';
import { proxyToBackend } from '@/lib/school/backend-proxy';

/**
 * POST /api/student/submissions
 *
 * Hands an assignment in. Proxied to the Express endpoint so the real
 * `assignment.submit` permission check, the deadline check and the teacher
 * notification all run: `backend/src/routes/assignments.routes.ts`.
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  return proxyToBackend(req, '/api/assignments/submit', { method: 'POST', body });
}
