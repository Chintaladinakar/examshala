import { AppError } from '@/lib/error-handler';

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, '') || 'http://localhost:5000';

/**
 * Paths `fetchJson` keeps on this origin (Next.js route handlers). Every other
 * path is sent to the Express backend at `NEXT_PUBLIC_API_BASE_URL`; the
 * server-side student data layer relies on that to call `/api/student/*`
 * with a Bearer token. Use `api()` below for same-origin calls from the browser.
 */
function isLocalPath(path: string): boolean {
  const p = path.split('?')[0]!;
  return (
    p.startsWith('/api/results') ||
    p.startsWith('/api/proxy/') ||
    p === '/api/auth/session' ||
    p === '/api/auth/refresh'
  );
}

type Envelope<T> = {
  success?: boolean;
  data?: T;
  message?: string;
  code?: string;
  error?: string | { code?: string; message?: string };
};

async function readJson(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

function errorFrom(body: unknown, status: number): AppError {
  const env = (body && typeof body === 'object' ? body : {}) as Envelope<unknown>;
  let code: string | undefined;
  let message: string | undefined;
  if (typeof env.error === 'object' && env.error) {
    code = env.error.code;
    message = env.error.message;
  } else if (typeof env.error === 'string') {
    message = env.error;
  }
  code = code ?? env.code;
  message = message ?? env.message ?? `Request failed (${status})`;
  return new AppError(message, { kind: 'http', status, code, details: body });
}

/**
 * Backend-aware JSON fetch.
 *
 * - Paths that belong to Next.js route handlers stay same-origin so the
 *   browser attaches the HttpOnly session cookie.
 * - Backend-only paths (auth endpoints) are sent to `NEXT_PUBLIC_API_BASE_URL`.
 * - Returns the whole response envelope; throws `AppError` (with status, code
 *   and the server's message) on any non-2xx or `success: false` response.
 */
export async function fetchJson<T = any>(
  pathOrUrl: string,
  options?: RequestInit & { action?: string }
): Promise<T> {
  const { action: _action, ...init } = options ?? {};
  const url = pathOrUrl.startsWith('http')
    ? pathOrUrl
    : isLocalPath(pathOrUrl)
      ? pathOrUrl
      : `${API_BASE_URL}${pathOrUrl}`;

  let response: Response;
  try {
    response = await fetch(url, { ...init, cache: 'no-store' });
  } catch (err) {
    throw new AppError('Network error', { kind: 'network', details: err });
  }

  const body = await readJson(response);
  const env = body as Envelope<unknown> | null;
  if (!response.ok || env?.success === false) {
    throw errorFrom(body, response.status);
  }
  return body as T;
}

/**
 * Same-origin helper for this app's own `/api/*` route handlers, which all
 * reply with `{ success, data, error: { code, message } }`. Resolves to
 * `data` directly.
 */
export async function api<T = unknown>(
  path: string,
  init?: Omit<RequestInit, 'body'> & { body?: unknown }
): Promise<T> {
  const { body, headers, ...rest } = init ?? {};
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(path, {
      ...rest,
      cache: 'no-store',
      headers: isForm ? headers : { 'Content-Type': 'application/json', ...(headers ?? {}) },
      body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
    });
  } catch (err) {
    throw new AppError('Network error', { kind: 'network', details: err });
  }
  const parsed = await readJson(response);
  const env = parsed as Envelope<T> | null;
  if (!response.ok || !env || env.success === false) {
    throw errorFrom(parsed, response.status);
  }
  // `data: null` is a real answer ("there is no rubric yet"), so only a missing
  // key falls back to the whole body. Using `??` here returned the envelope
  // itself for a null payload, which is truthy, so callers read `.criteria` off
  // the envelope and crashed instead of seeing nothing.
  return (env.data === undefined ? (env as unknown) : env.data) as T;
}

api.get = <T = unknown>(path: string, init?: RequestInit) => api<T>(path, { ...init, method: 'GET' });
api.post = <T = unknown>(path: string, body?: unknown, init?: RequestInit) =>
  api<T>(path, { ...init, method: 'POST', body });
api.patch = <T = unknown>(path: string, body?: unknown, init?: RequestInit) =>
  api<T>(path, { ...init, method: 'PATCH', body });
api.put = <T = unknown>(path: string, body?: unknown, init?: RequestInit) =>
  api<T>(path, { ...init, method: 'PUT', body });
api.delete = <T = unknown>(path: string, body?: unknown, init?: RequestInit) =>
  api<T>(path, { ...init, method: 'DELETE', body });
