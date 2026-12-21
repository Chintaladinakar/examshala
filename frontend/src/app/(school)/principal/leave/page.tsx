'use client';

import * as React from 'react';
import { CalendarOff, Check, Inbox, RotateCw, X } from 'lucide-react';
import { PageHeader } from '@/components/app/page-header';
import { Panel } from '@/components/app/panel';
import { PrincipalOnly } from '@/components/app/principal-only';
import { StatStrip } from '@/components/app/stat-strip';
import { RelativeTime } from '@/components/app/relative-time';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { SearchInput, Toolbar } from '@/components/app/toolbar';
import {
  LeaveReviewDialog,
  leaveDays,
  leaveRange,
  type LeaveReviewRow,
  type ReviewAction,
} from '@/components/school/leave/review-dialog';
import { PersonCell } from '@/components/school/people/people-shared';
import { useSchool } from '@/components/shell/school-shell';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { api } from '@/lib/api';
import { formatDate, formatNumber, pluralize } from '@/lib/format';

const ALL = '__all__';

/**
 * Leave review. Everything waiting on a decision is at the top; the rest is
 * history, filtered but never acted on again, because the API has no way to
 * reverse a decision once it is made.
 */
export default function PrincipalLeavePage() {
  const { principalMode } = useSchool();

  const [requests, setRequests] = React.useState<LeaveReviewRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState<unknown>(null);

  const [search, setSearch] = React.useState('');
  const [roleFilter, setRoleFilter] = React.useState(ALL);
  const [statusFilter, setStatusFilter] = React.useState(ALL);

  const [review, setReview] = React.useState<{ row: LeaveReviewRow; action: ReviewAction } | null>(null);

  const load = React.useCallback(async (keepData: boolean) => {
    if (keepData) setRefreshing(true);
    else setLoading(true);
    try {
      const rows = await api.get<LeaveReviewRow[]>('/api/leave/all');
      setRequests(Array.isArray(rows) ? rows : []);
      setError(null);
    } catch (err) {
      setError(err);
      setRequests([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  React.useEffect(() => {
    if (!principalMode) {
      setLoading(false);
      return;
    }
    void load(false);
  }, [principalMode, load]);

  const matches = React.useCallback(
    (row: LeaveReviewRow) => {
      const query = search.trim().toLowerCase();
      const matchesText =
        !query || `${row.Requester.name} ${row.Requester.email} ${row.reason}`.toLowerCase().includes(query);
      const matchesRole = roleFilter === ALL || row.requesterRole === roleFilter;
      return matchesText && matchesRole;
    },
    [search, roleFilter]
  );

  const pending = React.useMemo(
    () => requests.filter((row) => row.status === 'pending' && matches(row)),
    [requests, matches]
  );

  const decided = React.useMemo(
    () =>
      requests.filter(
        (row) => row.status !== 'pending' && matches(row) && (statusFilter === ALL || row.status === statusFilter)
      ),
    [requests, matches, statusFilter]
  );

  const counts = React.useMemo(() => {
    let awaiting = 0;
    let approved = 0;
    let rejected = 0;
    let daysAwaiting = 0;
    for (const row of requests) {
      if (row.status === 'pending') {
        awaiting += 1;
        daysAwaiting += leaveDays(row);
      } else if (row.status === 'approved') approved += 1;
      else if (row.status === 'rejected') rejected += 1;
    }
    return { awaiting, approved, rejected, daysAwaiting };
  }, [requests]);

  const filtersActive = search.trim() !== '' || roleFilter !== ALL || statusFilter !== ALL;

  function clearFilters() {
    setSearch('');
    setRoleFilter(ALL);
    setStatusFilter(ALL);
  }

  function onReviewed(updated: LeaveReviewRow) {
    setRequests((prev) => prev.map((row) => (row.id === updated.id ? updated : row)));
  }

  if (!principalMode) {
    return <PrincipalOnly title="Leave" what="Reviewing leave requests" />;
  }

  return (
    <>
      <PageHeader
        title="Leave requests"
        description="Days off asked for by teachers and students. Approving one notifies them straight away."
        actions={
          <Button
            variant="ghost"
            size="icon"
            type="button"
            aria-label="Refresh"
            onClick={() => void load(true)}
            disabled={loading || refreshing}
          >
            <RotateCw className={refreshing ? 'animate-spin' : undefined} />
          </Button>
        }
      />

      {error && requests.length === 0 ? (
        <Panel>
          <ErrorState error={error} title="Leave requests didn’t load" onRetry={() => void load(false)} />
        </Panel>
      ) : (
        <div className="space-y-6">
          {!loading && requests.length > 0 && (
            <StatStrip
              stats={[
                {
                  label: 'Awaiting decision',
                  value: formatNumber(counts.awaiting),
                  hint: counts.awaiting > 0 ? `${pluralize(counts.daysAwaiting, 'day')} requested` : undefined,
                },
                { label: 'Approved', value: formatNumber(counts.approved) },
                { label: 'Rejected', value: formatNumber(counts.rejected) },
              ]}
            />
          )}

          {!loading && requests.length > 0 && (
            <Toolbar>
              <SearchInput value={search} onChange={setSearch} placeholder="Search by name or reason" />
              <Select value={roleFilter} onValueChange={setRoleFilter}>
                <SelectTrigger className="w-36" aria-label="Filter by role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Everyone</SelectItem>
                  <SelectItem value="teacher">Teachers</SelectItem>
                  <SelectItem value="student">Students</SelectItem>
                </SelectContent>
              </Select>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-40" aria-label="Filter history by decision">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Any decision</SelectItem>
                  <SelectItem value="approved">Approved</SelectItem>
                  <SelectItem value="rejected">Rejected</SelectItem>
                </SelectContent>
              </Select>
              {filtersActive && (
                <Button variant="ghost" type="button" onClick={clearFilters}>
                  Clear filters
                </Button>
              )}
            </Toolbar>
          )}

          <Panel
            title="Waiting for you"
            description={!loading && counts.awaiting > 0 ? pluralize(counts.awaiting, 'request') : undefined}
            flush
          >
            {loading ? (
              <ListSkeleton rows={2} />
            ) : pending.length === 0 ? (
              <EmptyState
                icon={Inbox}
                title={counts.awaiting === 0 ? 'Nothing to decide' : 'No pending request matches'}
                description={
                  counts.awaiting === 0
                    ? 'New requests from teachers and students land here, and they are notified as soon as you decide.'
                    : 'Clear the filters to see the requests still waiting.'
                }
                action={
                  counts.awaiting > 0 ? (
                    <Button variant="ghost" type="button" onClick={clearFilters}>
                      Clear filters
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <ul className="divide-y">
                {pending.map((row) => (
                  <li key={row.id} className="px-4 py-4 md:px-5">
                    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
                      <div className="min-w-0">
                        <PersonCell
                          name={row.Requester.name}
                          secondary={
                            <>
                              {row.requesterRole === 'student' ? 'Student' : 'Teacher'} ·{' '}
                              <RelativeTime value={row.createdAt} prefix="asked" className="inline" />
                            </>
                          }
                        />
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          type="button"
                          onClick={() => setReview({ row, action: 'reject' })}
                        >
                          <X />
                          Reject
                        </Button>
                        <Button size="sm" type="button" onClick={() => setReview({ row, action: 'approve' })}>
                          <Check />
                          Approve
                        </Button>
                      </div>
                    </div>
                    <p className="mt-3 text-sm font-medium">
                      {leaveRange(row)}
                      <span className="ml-1.5 font-normal text-muted-foreground">
                        ({pluralize(leaveDays(row), 'day')})
                      </span>
                    </p>
                    <p className="mt-1 max-w-[70ch] text-sm break-words text-muted-foreground">{row.reason}</p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel
            title="Decided"
            description={!loading && decided.length > 0 ? pluralize(decided.length, 'request') : undefined}
            flush
          >
            {loading ? (
              <ListSkeleton rows={2} />
            ) : decided.length === 0 ? (
              <EmptyState
                icon={CalendarOff}
                title={filtersActive ? 'No decision matches' : 'No decisions yet'}
                description={
                  filtersActive
                    ? 'Try a different name, role or decision.'
                    : 'Requests you approve or reject stay here with the note you left.'
                }
                action={
                  filtersActive ? (
                    <Button variant="ghost" type="button" onClick={clearFilters}>
                      Clear filters
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <ul className="divide-y">
                {decided.map((row) => (
                  <li key={row.id} className="px-4 py-4 md:px-5">
                    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{row.Requester.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {row.requesterRole === 'student' ? 'Student' : 'Teacher'} · {leaveRange(row)} ·{' '}
                          {pluralize(leaveDays(row), 'day')}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <StatusBadge status={row.status} />
                        {row.reviewedAt && (
                          <span className="text-xs text-muted-foreground">{formatDate(row.reviewedAt)}</span>
                        )}
                      </div>
                    </div>
                    <p className="mt-2 max-w-[70ch] text-sm break-words text-muted-foreground">{row.reason}</p>
                    {row.reviewNote && (
                      <p className="mt-2 max-w-[70ch] text-sm break-words">
                        <span className="text-muted-foreground">Your note: </span>
                        {row.reviewNote}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      )}

      <LeaveReviewDialog
        request={review?.row ?? null}
        action={review?.action ?? 'approve'}
        onOpenChange={(next) => {
          if (!next) setReview(null);
        }}
        onReviewed={onReviewed}
      />
    </>
  );
}
