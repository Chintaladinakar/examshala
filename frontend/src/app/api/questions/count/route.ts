import { NextRequest } from 'next/server';
import { proxyToBackend } from '@/lib/school/backend-proxy';

/**
 * How many questions match a filter, as `{ total }`.
 *
 * Takes the same query parameters as the list. The principal dashboard uses it for the
 * size of the review queue, instead of fetching a capped page of rows and counting those.
 */
export async function GET(req: NextRequest) {
  const qs = req.nextUrl.search;
  return proxyToBackend(req, `/api/questions/count${qs}`, { method: 'GET' });
}
