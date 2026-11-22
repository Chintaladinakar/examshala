import { NextRequest, NextResponse } from 'next/server';
import { tryRefreshAccessToken } from '@/lib/auth-session';

const BACKEND_BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:5000').replace(/\/$/, '');

/**
 * Streams one file attached to one assignment submission.
 *
 * The browser navigates here directly, so this is a real GET that forwards the session
 * cookie and lets the backend decide: handed-in work is readable by the student who wrote
 * it, a teacher of that class and the workspace's principal, and is a 404 to everyone else
 * (`backend/src/controllers/assignments.controller.ts`, `streamSubmissionFile`). Both the
 * student's own view of their submission and the teacher's grading sheet use this one path.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string; fileId: string }> }) {
  const { id, fileId } = await params;
  const cookie = req.headers.get('cookie') || '';
  const url = `${BACKEND_BASE_URL}/api/assignments/submissions/${encodeURIComponent(id)}/files/${encodeURIComponent(fileId)}`;

  let backendRes: Response;
  try {
    backendRes = await fetch(url, { headers: { cookie }, cache: 'no-store' });

    // The access token cookie is short-lived; a 401 usually means it expired while the tab
    // sat open. Refresh once and retry before telling the reader the file is gone.
    if (backendRes.status === 401) {
      const refreshedToken = await tryRefreshAccessToken();
      if (refreshedToken) {
        backendRes = await fetch(url, { headers: { cookie: `session_token=${refreshedToken}` }, cache: 'no-store' });
      }
    }
  } catch {
    return new NextResponse('The server took too long to respond. Try opening the file again.', {
      status: 504,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  if (!backendRes.ok || !backendRes.body) {
    const message =
      backendRes.status === 401 || backendRes.status === 403
        ? 'Sign in again to open this file.'
        : 'This file is no longer available.';
    return new NextResponse(message, {
      status: backendRes.status,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  return new NextResponse(backendRes.body, {
    status: backendRes.status,
    headers: {
      'Content-Type': backendRes.headers.get('content-type') || 'application/octet-stream',
      'Content-Disposition': backendRes.headers.get('content-disposition') || 'inline',
    },
  });
}
