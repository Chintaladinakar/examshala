'use client';

import * as React from 'react';
import { Check, RotateCw, X } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { PageHeader } from '@/components/app/page-header';
import { Panel } from '@/components/app/panel';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { PersonCell, PrincipalOnly, serverMessage } from '@/components/school/people/people-shared';
import { useSchool } from '@/components/shell/school-shell';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { formatDate, formatRelative, pluralize } from '@/lib/format';

type JoinRequest = {
  id: string;
  name: string | null;
  email: string;
  requestedRole: 'student' | 'teacher';
  requestDate: string;
  status: 'pending' | 'approved' | 'rejected';
  decidedAt: string | null;
};

const roleLabel = { student: 'Student', teacher: 'Teacher' } as const;

export default function PrincipalJoinRequestsPage() {
  const { principalMode } = useSchool();

  const [requests, setRequests] = React.useState<JoinRequest[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);
  const [decision, setDecision] = React.useState<{ request: JoinRequest; action: 'approve' | 'reject' } | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<JoinRequest[]>('/api/principal/join-request?history=1');
      setRequests(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (principalMode) void load();
    else setLoading(false);
  }, [principalMode, load]);

  const pending = requests.filter((r) => r.status === 'pending');
  const decided = requests.filter((r) => r.status !== 'pending');

  async function decide(request: JoinRequest, action: 'approve' | 'reject') {
    try {
      await api.patch('/api/principal/join-request', { requestId: request.id, action });
      const who = request.name ?? request.email;
      toast.success(
        action === 'approve'
          ? `${who} joined as a ${roleLabel[request.requestedRole].toLowerCase()}`
          : `Request from ${who} rejected`
      );
      await load();
    } catch (err) {
      toast.error(serverMessage(err, 'update'));
      throw err;
    }
  }

  if (!principalMode) {
    return <PrincipalOnly title="Admission requests" what="Approving admission requests" />;
  }

  const description = loading
    ? 'People asking to join this workspace with your workspace code.'
    : pending.length > 0
      ? `${pluralize(pending.length, 'request')} waiting for a decision.`
      : 'Nothing waiting. New requests appear here for a decision.';

  return (
    <>
      <PageHeader
        title="Admission requests"
        description={description}
        actions={
          <Button variant="outline" onClick={() => void load()} disabled={loading}>
            <RotateCw className={loading ? 'animate-spin' : undefined} />
            Refresh
          </Button>
        }
      />

      {error && !loading ? (
        <Panel flush>
          <ErrorState error={error} onRetry={() => void load()} />
        </Panel>
      ) : (
        <div className="space-y-6">
          <Panel
            title="Pending"
            description="Approving gives the account access to this workspace straight away."
            flush
          >
            {loading ? (
              <ListSkeleton rows={2} />
            ) : pending.length === 0 ? (
              <EmptyState
                title="No requests waiting"
                description="Share your workspace code with teachers and students. Their requests to join arrive here."
              />
            ) : (
              <ul className="divide-y">
                {pending.map((r) => (
                  <li
                    key={r.id}
                    className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between md:px-5"
                  >
                    <div className="min-w-0">
                      <PersonCell name={r.name ?? r.email} secondary={r.name ? r.email : null} />
                      <p className="mt-1.5 text-xs text-muted-foreground" suppressHydrationWarning>
                        {roleLabel[r.requestedRole]} · asked {formatRelative(r.requestDate)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Button variant="ghost" onClick={() => setDecision({ request: r, action: 'reject' })}>
                        <X />
                        Reject
                      </Button>
                      <Button onClick={() => setDecision({ request: r, action: 'approve' })}>
                        <Check />
                        Approve
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          {(loading || decided.length > 0) && (
            <Panel title="Decided" description="The last requests you approved or rejected." flush>
              {loading ? (
                <ListSkeleton rows={2} />
              ) : (
                <ul className="divide-y">
                  {decided.map((r) => (
                    <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-3.5 md:px-5">
                      <div className="min-w-0">
                        <PersonCell name={r.name ?? r.email} secondary={r.name ? r.email : null} />
                        <p className="mt-1.5 text-xs text-muted-foreground">
                          {roleLabel[r.requestedRole]} · asked {formatDate(r.requestDate)}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <StatusBadge status={r.status} />
                        {r.decidedAt && (
                          <span className="text-xs text-muted-foreground">{formatDate(r.decidedAt)}</span>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          )}
        </div>
      )}

      <ConfirmDialog
        open={decision !== null}
        onOpenChange={(o) => !o && setDecision(null)}
        title={
          decision?.action === 'approve'
            ? `Approve ${decision?.request.name ?? decision?.request.email}?`
            : `Reject ${decision?.request.name ?? decision?.request.email}?`
        }
        description={
          decision?.action === 'approve'
            ? `They join this workspace as a ${roleLabel[decision.request.requestedRole].toLowerCase()} and can sign in immediately. They are notified.`
            : 'They keep their account but stay outside this workspace, and they are notified. They can request again later.'
        }
        confirmLabel={decision?.action === 'approve' ? 'Approve' : 'Reject'}
        destructive={decision?.action === 'reject'}
        onConfirm={async () => {
          if (decision) await decide(decision.request, decision.action);
        }}
      />
    </>
  );
}
