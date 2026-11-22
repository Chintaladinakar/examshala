import { NextRequest } from 'next/server';
import { jsonError } from '@/lib/school/http';
import { proxyToBackend } from '@/lib/school/backend-proxy';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const userId = searchParams.get('userId');
  const actionType = searchParams.get('actionType');
  const params = new URLSearchParams();
  if (userId) params.set('userId', userId);
  if (actionType) params.set('actionType', actionType);
  const qs = params.toString() ? `?${params.toString()}` : '';
  return proxyToBackend(req, `/api/school/settings${qs}`, { method: 'GET' });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    entityType?: 'class' | 'subject';
    name?: string;
    departmentId?: string;
  };

  if (body.entityType === 'class') {
    return proxyToBackend(req, '/api/school/classes/create', {
      method: 'POST',
      body: { name: body.name, departmentId: body.departmentId },
    });
  }
  if (body.entityType === 'subject') {
    return proxyToBackend(req, '/api/school/subjects', { method: 'POST', body: { name: body.name } });
  }
  return jsonError('BAD_REQUEST', 'Unknown entityType', 400);
}

/** Workspace columns `updateWorkspaceProfile` accepts beside the name. */
const WORKSPACE_FIELDS = [
  'institutionType',
  'address',
  'contactNumber',
  'contactEmail',
  'academicYear',
  'term',
  'semester',
] as const;

export async function PATCH(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    action?: 'update_workspace' | 'archive_class';
    workspaceName?: string;
    classId?: string;
  } & Partial<Record<(typeof WORKSPACE_FIELDS)[number], string | null>>;

  if (body.action === 'update_workspace') {
    // Only the keys the caller actually sent are forwarded: the backend leaves
    // a column alone when its key is absent, so one panel's save cannot blank
    // the fields another panel owns.
    const payload: Record<string, unknown> = { workspaceName: body.workspaceName };
    for (const field of WORKSPACE_FIELDS) {
      if (body[field] !== undefined) payload[field] = body[field];
    }
    return proxyToBackend(req, '/api/school/settings/workspace', { method: 'PATCH', body: payload });
  }
  if (body.action === 'archive_class') {
    if (!body.classId) return jsonError('BAD_REQUEST', 'classId is required', 400);
    return proxyToBackend(req, `/api/school/classes/${encodeURIComponent(body.classId)}`, { method: 'DELETE' });
  }
  return jsonError('BAD_REQUEST', 'Unknown action', 400);
}
