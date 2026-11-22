'use client';

import * as React from 'react';
import Link from 'next/link';
import { ChevronRight, Inbox, Mail, RotateCw } from 'lucide-react';
import { MetadataPopover, prettyAction, prettyEntity, type AuditLog } from '@/components/admin/audit';
import { isPlatformInvitation, type InviteRow } from '@/components/admin/invite-status';
import { RelativeTime } from '@/components/app/relative-time';
import { normalizeRole, normalizeStatus } from '@/components/admin/roles';
import { PageHeader } from '@/components/app/page-header';
import { Panel } from '@/components/app/panel';
import { StatStrip } from '@/components/app/stat-strip';
import { EmptyState, ErrorState, PageSkeleton } from '@/components/app/states';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { formatNumber, formatPercent, pluralize } from '@/lib/format';

type AdminUser = { id: string; role: string; status: string; isActive: boolean };
type WorkspaceRow = { id: string; status: string };
type WorkspaceRequest = { id: string; status: string };

export default function AdminOverviewPage() {
  const [users, setUsers] = React.useState<AdminUser[]>([]);
  const [workspaces, setWorkspaces] = React.useState<WorkspaceRow[]>([]);
  const [requests, setRequests] = React.useState<WorkspaceRequest[]>([]);
  const [invites, setInvites] = React.useState<InviteRow[]>([]);
  const [logs, setLogs] = React.useState<AuditLog[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // The admin API has no count endpoints, so the figures below are derived
      // from the same lists the other screens load.
      const [userData, workspaceData, requestData, inviteData, logData] = await Promise.all([
        api.get<AdminUser[]>('/api/proxy/api/admin/users'),
        api.get<WorkspaceRow[]>('/api/admin/workspaces'),
        api.get<WorkspaceRequest[]>('/api/admin/workspace-requests'),
        // The same endpoint the Invitations screen reads, not the raw backend list:
        // that one reports every unaccepted row as PENDING for ever, while the screen
        // this tile links to calls anything older than seven days EXPIRED. Counting
        // the raw list here promised invitations the screen then showed as expired.
        api.get<InviteRow[]>('/api/admin/workspace-invitations'),
        api.get<AuditLog[]>('/api/proxy/api/admin/logs'),
      ]);
      setUsers(Array.isArray(userData) ? userData : []);
      setWorkspaces(Array.isArray(workspaceData) ? workspaceData : []);
      setRequests(Array.isArray(requestData) ? requestData : []);
      setInvites(Array.isArray(inviteData) ? inviteData : []);
      setLogs(Array.isArray(logData) ? logData : []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const pendingRequests = requests.filter((r) => (r.status || '').toUpperCase() === 'PENDING').length;
  // Platform invitations only: a PENDING_APPROVAL row is someone asking to join a
  // workspace, which that workspace's principal decides, not an administrator.
  const pendingInvites = invites.filter(
    (i) => isPlatformInvitation(i) && (i.status || '').toUpperCase() === 'PENDING'
  ).length;

  const totalUsers = users.length;
  const activeUsers = users.filter((u) => normalizeStatus(u.status, u.isActive) === 'ACTIVE').length;
  const invitedUsers = users.filter((u) => normalizeStatus(u.status, u.isActive) === 'INVITED').length;
  const teachers = users.filter((u) => normalizeRole(u.role) === 'teacher').length;
  const principals = users.filter((u) => normalizeRole(u.role) === 'principal').length;
  const suspendedWorkspaces = workspaces.filter((w) => (w.status || '').toUpperCase() === 'SUSPENDED').length;

  if (loading) {
    return (
      <>
        <PageHeader title="Overview" description="What is waiting on you, and how the platform is doing." />
        <PageSkeleton />
      </>
    );
  }

  if (error) {
    return (
      <>
        <PageHeader title="Overview" description="What is waiting on you, and how the platform is doing." />
        <ErrorState error={error} title="The overview didn’t load" onRetry={() => void load()} />
      </>
    );
  }

  const attention = [
    {
      key: 'requests',
      href: '/admin/workspace-requests',
      icon: Inbox,
      count: pendingRequests,
      title: pendingRequests === 1 ? '1 workspace request to review' : `${formatNumber(pendingRequests)} workspace requests to review`,
      description: 'An institution is waiting to be approved before it can start using EDUsphere.',
    },
    {
      key: 'invites',
      href: '/admin/invites',
      icon: Mail,
      count: pendingInvites,
      title: pendingInvites === 1 ? '1 invitation not accepted yet' : `${formatNumber(pendingInvites)} invitations not accepted yet`,
      description: 'These people have an account but have not signed in.',
    },
  ].filter((item) => item.count > 0);

  const recentLogs = logs.slice(0, 8);

  return (
    <>
      <PageHeader
        title="Overview"
        description="What is waiting on you, and how the platform is doing."
        actions={
          <Button variant="outline" onClick={() => void load()}>
            <RotateCw />
            Refresh
          </Button>
        }
      />

      <div className="space-y-6">
        <Panel title="Needs attention" flush={attention.length > 0}>
          {attention.length === 0 ? (
            <EmptyState
              title="Nothing is waiting"
              description="New workspace requests and unaccepted invitations appear here."
            />
          ) : (
            <ul className="divide-y">
              {attention.map((item) => (
                <li key={item.key}>
                  <Link
                    href={item.href}
                    className="flex items-center gap-4 px-4 py-3.5 outline-none transition-colors hover:bg-accent/50 focus-visible:bg-accent/50 md:px-5"
                  >
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-md border">
                      <item.icon className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{item.title}</span>
                      <span className="block truncate text-xs text-muted-foreground">{item.description}</span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <StatStrip
          stats={[
            {
              label: 'Users',
              value: formatNumber(totalUsers),
              hint: invitedUsers > 0 ? `${formatNumber(invitedUsers)} invited` : undefined,
              href: '/admin/users',
            },
            {
              label: 'Active users',
              value: formatNumber(activeUsers),
              hint: totalUsers > 0 ? `${formatPercent((activeUsers / totalUsers) * 100, 0)} of accounts` : undefined,
              href: '/admin/users',
            },
            {
              label: 'Workspaces',
              value: formatNumber(workspaces.length),
              hint: suspendedWorkspaces > 0 ? `${formatNumber(suspendedWorkspaces)} suspended` : 'All active',
              trend: suspendedWorkspaces > 0 ? 'down' : 'flat',
              href: '/admin/workspaces',
            },
            {
              label: 'Teachers',
              value: formatNumber(teachers),
              hint: `${pluralize(principals, 'principal')}`,
              href: '/admin/users',
            },
          ]}
        />

        <Panel
          title="Recent activity"
          description="The last platform events recorded in the audit log."
          action={
            <Button variant="ghost" size="sm" asChild>
              <Link href="/admin/logs">View all</Link>
            </Button>
          }
          flush={recentLogs.length > 0}
        >
          {recentLogs.length === 0 ? (
            <EmptyState
              title="No activity yet"
              description="Approving a workspace, inviting someone or changing an account writes an entry here."
            />
          ) : (
            <ul className="divide-y">
              {recentLogs.map((log) => (
                <li key={log.id} className="flex items-start gap-4 px-4 py-3 md:px-5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{prettyAction(log.action)}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {log.userName || 'System'} · {prettyEntity(log.entity)}
                      {log.entityId ? <span className="font-mono"> {log.entityId}</span> : null}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <span className="hidden sm:block">
                      <MetadataPopover metadata={log.metadata} label="Details" />
                    </span>
                    <span className="text-xs text-muted-foreground">
                      <RelativeTime value={log.createdAt} />
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
