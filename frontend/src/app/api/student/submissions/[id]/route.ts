import { NextRequest } from 'next/server';
import { proxyToBackend } from '@/lib/school/backend-proxy';

/**
 * PUT /api/student/submissions/:id
 *
 * Revises a submission the student already handed in. The Express endpoint
 * owns the rules: it checks the submission belongs to the caller and refuses
 * any change after the due date.
 */
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  return proxyToBackend(req, `/api/assignments/submit/${encodeURIComponent(id)}`, { method: 'PUT', body });
}
