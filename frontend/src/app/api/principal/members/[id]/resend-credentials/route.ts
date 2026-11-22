import { NextRequest } from 'next/server';
import { proxyToBackend } from '@/lib/school/backend-proxy';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return proxyToBackend(req, `/api/school/members/${encodeURIComponent(id)}/resend-credentials`, {
    method: 'POST',
    body: {},
  });
}
