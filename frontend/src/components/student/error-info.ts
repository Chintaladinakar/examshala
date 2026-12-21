/**
 * Server components can't hand an Error instance to a client component, so the
 * student screens pass the two serialisable facts the error view needs:
 * the HTTP status and the backend error code.
 */
export type StudentErrorInfo = { status?: number; code?: string };

export function toErrorInfo(err: unknown): StudentErrorInfo {
  if (!err || typeof err !== 'object') return {};
  const record = err as Record<string, unknown>;
  const status =
    typeof record.status === 'number'
      ? record.status
      : typeof (record.response as Record<string, unknown> | undefined)?.status === 'number'
        ? ((record.response as Record<string, unknown>).status as number)
        : undefined;
  const code = typeof record.code === 'string' ? record.code : undefined;
  return { status, code };
}
