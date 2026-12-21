'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, FileText, RotateCw } from 'lucide-react';
import { PageHeader } from '@/components/app/page-header';
import { DetailList, Panel } from '@/components/app/panel';
import { EmptyState, ErrorState } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { useResource } from '@/hooks/use-resource';
import { formatDate } from '@/lib/format';

export type WorkspaceRequest = {
  id: string;
  name: string;
  /** PENDING while a platform admin reviews it, then ACTIVE or REJECTED. */
  status: string;
  createdAt: string;
  institutionType?: string;
  description?: string;
  contactName?: string;
  phone?: string;
  email?: string;
  studentsCount?: string;
  teachersCount?: string;
  academicType?: string;
  country?: string;
  state?: string;
  city?: string;
  address?: string;
  website?: string;
  rejectionReason?: string;
  /** The join code teachers and students use. Only set once approved. */
  code?: string;
};

function statusLine(status: string): string {
  switch (status.toUpperCase()) {
    case 'PENDING':
      return 'A platform administrator is reviewing the details you sent. You will get an email when there is a decision.';
    case 'ACTIVE':
      return 'The workspace is open and you are its principal. Set it up and you can start adding teachers and students.';
    case 'REJECTED':
      return 'This request was not approved. You can send a new one with corrected details.';
    default:
      return 'This request is no longer in review.';
  }
}

/**
 * The state of this user's workspace request. Served at /workspace/status;
 * /workspace/request-status redirects here.
 */
export function WorkspaceRequestStatus() {
  const { data, error, loading, refreshing, reload } = useResource<WorkspaceRequest[]>(
    '/api/principal/workspace-request'
  );

  const requests = React.useMemo(() => (Array.isArray(data) ? data : []), [data]);
  const current = requests[0];
  const earlier = requests.slice(1);

  return (
    <>
      <PageHeader
        back={{ href: '/workspace/onboarding', label: 'Back to options' }}
        title="Your workspace request"
        description="Where your request to start an institution stands."
        actions={
          <Button variant="outline" onClick={() => void reload()} disabled={loading || refreshing}>
            {refreshing ? <Spinner /> : <RotateCw />}
            Refresh
          </Button>
        }
      />

      {loading && (
        <Panel>
          <div className="space-y-4" aria-busy="true" aria-label="Loading">
            <Skeleton className="h-5 w-24 rounded-full" />
            <Skeleton className="h-5 w-56" />
            <Skeleton className="h-4 w-full" />
            <div className="space-y-2.5 pt-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-4 w-full" />
              ))}
            </div>
          </div>
        </Panel>
      )}

      {!loading && !!error && (
        <Panel>
          <ErrorState error={error} title="We couldn’t load your request" onRetry={() => void reload()} />
        </Panel>
      )}

      {!loading && !error && !current && (
        <Panel>
          <EmptyState
            icon={FileText}
            title="No request yet"
            description="Once you ask to start an institution, its progress through review appears here."
            action={
              <Button asChild>
                <Link href="/workspace/request">Start an institution</Link>
              </Button>
            }
          />
        </Panel>
      )}

      {!loading && !error && current && (
        <div className="space-y-6">
          <Panel
            title={current.name}
            description={`Sent ${formatDate(current.createdAt)}`}
            action={<StatusBadge status={current.status} />}
          >
            <div className="space-y-5">
              <p className="text-sm text-muted-foreground">{statusLine(current.status)}</p>

              {current.status.toUpperCase() === 'REJECTED' && current.rejectionReason && (
                <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3">
                  <p className="text-sm font-medium text-destructive">Why it was turned down</p>
                  <p className="mt-1 text-sm text-foreground">{current.rejectionReason}</p>
                </div>
              )}

              {current.status.toUpperCase() === 'ACTIVE' && current.code && (
                <div className="rounded-lg bg-muted/30 p-3">
                  <p className="text-sm font-medium">Join code</p>
                  <p className="mt-1 font-mono text-sm tracking-wide select-all">{current.code}</p>
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    Teachers and students use this code to ask to join the workspace.
                  </p>
                </div>
              )}

              <DetailList
                items={[
                  ...(current.institutionType ? [{ label: 'Type', value: current.institutionType }] : []),
                  ...(current.contactName ? [{ label: 'Contact', value: current.contactName }] : []),
                  ...(current.email ? [{ label: 'Email', value: current.email }] : []),
                  ...(current.phone ? [{ label: 'Phone', value: current.phone }] : []),
                  ...(current.city || current.state
                    ? [
                        {
                          label: 'Location',
                          value: [current.city, current.state, current.country].filter(Boolean).join(', '),
                        },
                      ]
                    : []),
                  ...(current.studentsCount || current.teachersCount
                    ? [
                        {
                          label: 'Size',
                          value: [
                            current.studentsCount ? `${current.studentsCount} students` : null,
                            current.teachersCount ? `${current.teachersCount} teachers` : null,
                          ]
                            .filter(Boolean)
                            .join(', '),
                        },
                      ]
                    : []),
                ]}
              />
            </div>
          </Panel>

          {current.status.toUpperCase() === 'ACTIVE' && (
            <Button asChild size="lg" className="h-10 w-full">
              <Link href="/workspace/setup">
                Set up {current.name}
                <ArrowRight />
              </Link>
            </Button>
          )}

          {current.status.toUpperCase() === 'REJECTED' && (
            <Button asChild size="lg" className="h-10 w-full">
              <Link href="/workspace/request">Send a new request</Link>
            </Button>
          )}

          {earlier.length > 0 && (
            <Panel title="Earlier requests" flush>
              <ul className="divide-y">
                {earlier.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-3 md:px-5">
                    <span className="min-w-0">
                      <span className="block truncate text-sm">{r.name}</span>
                      <span className="block text-xs text-muted-foreground">Sent {formatDate(r.createdAt)}</span>
                    </span>
                    <StatusBadge status={r.status} />
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      )}
    </>
  );
}
