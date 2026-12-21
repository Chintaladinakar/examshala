'use client';

import * as React from 'react';
import Link from 'next/link';
import { CalendarOff, Plus, RotateCw } from 'lucide-react';
import { PageHeader } from '@/components/app/page-header';
import { Panel } from '@/components/app/panel';
import { StatStrip } from '@/components/app/stat-strip';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { LeaveRequestDialog, type LeaveRequest } from '@/components/school/leave/leave-request-dialog';
import { useSchool } from '@/components/shell/school-shell';
import { leaveDays } from '@/components/school/leave/review-dialog';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { formatDate, formatNumber, formatRelative, pluralize } from '@/lib/format';

/**
 * Inclusive length of a leave request, counted in whole calendar days.
 *
 * Shared with the principal's review screen so a teacher and a principal never
 * read a different length for the same request.
 */
const lengthInDays = leaveDays;

function rangeLabel(request: LeaveRequest): string {
  const start = formatDate(request.startDate);
  const end = formatDate(request.endDate);
  return start === end ? start : `${start} – ${end}`;
}

export default function LeavePage() {
  const { isPrincipal } = useSchool();

  const [requests, setRequests] = React.useState<LeaveRequest[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);
  const [requestOpen, setRequestOpen] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<LeaveRequest[]>('/api/leave/mine');
      setRequests(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err);
      setRequests([]);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const stats = React.useMemo(() => {
    let pending = 0;
    let approved = 0;
    let approvedDays = 0;
    for (const request of requests) {
      const status = (request.status || '').toLowerCase();
      if (status === 'pending') pending += 1;
      if (status === 'approved') {
        approved += 1;
        approvedDays += lengthInDays(request);
      }
    }
    return { pending, approved, approvedDays };
  }, [requests]);

  return (
    <>
      <PageHeader
        title="Leave"
        description="Request days off and follow the principal's decision."
        actions={
          <>
            <Button variant="ghost" size="icon" aria-label="Refresh" onClick={() => void load()} disabled={loading}>
              <RotateCw className={loading ? 'animate-spin' : undefined} />
            </Button>
            <Button onClick={() => setRequestOpen(true)}>
              <Plus />
              Request leave
            </Button>
          </>
        }
      />

      {!loading && !error && requests.length > 0 && (
        <StatStrip
          className="mb-6"
          stats={[
            { label: 'Awaiting decision', value: formatNumber(stats.pending) },
            { label: 'Approved', value: formatNumber(stats.approved) },
            { label: 'Days approved', value: formatNumber(stats.approvedDays) },
          ]}
        />
      )}

      {error && !loading ? (
        <Panel>
          <ErrorState error={error} onRetry={() => void load()} />
        </Panel>
      ) : (
        <Panel
          flush
          title="My requests"
          description={loading || requests.length === 0 ? undefined : pluralize(requests.length, 'request')}
          action={
            isPrincipal ? (
              <Button asChild variant="outline" size="sm">
                <Link href="/principal/leave">Review requests</Link>
              </Button>
            ) : undefined
          }
        >
          {loading ? (
            <ListSkeleton rows={3} />
          ) : requests.length === 0 ? (
            <EmptyState
              icon={CalendarOff}
              title="No leave requests yet"
              description="Ask for days off here. The principal is notified and their decision appears on this page."
              action={
                <Button variant="outline" onClick={() => setRequestOpen(true)}>
                  <Plus />
                  Request leave
                </Button>
              }
            />
          ) : (
            <ul className="divide-y">
              {requests.map((request) => (
                <li key={request.id} className="px-4 py-4 md:px-5">
                  <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{rangeLabel(request)}</p>
                      <p className="text-xs text-muted-foreground" suppressHydrationWarning>
                        {pluralize(lengthInDays(request), 'day')} · requested {formatRelative(request.createdAt)}
                      </p>
                    </div>
                    <StatusBadge status={request.status} />
                  </div>
                  <p className="mt-2 max-w-[70ch] text-sm break-words text-muted-foreground">{request.reason}</p>
                  {request.reviewNote && (
                    <p className="mt-2 max-w-[70ch] text-sm break-words">
                      <span className="text-muted-foreground">Principal&rsquo;s note: </span>
                      {request.reviewNote}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      <LeaveRequestDialog
        open={requestOpen}
        onOpenChange={setRequestOpen}
        onCreated={(created) => setRequests((prev) => [created, ...prev])}
      />
    </>
  );
}
