'use client';

import * as React from 'react';
import Link from 'next/link';
import { Mail, RotateCw, UserPlus } from 'lucide-react';
import { SendInviteDialog } from '@/components/admin/invite-dialog';
import { InviteStatusBadge, isPlatformInvitation, type InviteRow } from '@/components/admin/invite-status';
import { RelativeTime } from '@/components/app/relative-time';
import { normalizeRole, roleName, ROLE_OPTIONS } from '@/components/admin/roles';
import { TableEmptyRow, TableFrame, TableLoadingRows } from '@/components/app/data-table';
import { PageHeader } from '@/components/app/page-header';
import { ErrorState } from '@/components/app/states';
import { SearchInput, Toolbar } from '@/components/app/toolbar';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '@/lib/api';
import { formatNumber, pluralize } from '@/lib/format';

type WorkspaceLite = { id: string; name: string };

const ALL = '__all__';
const COLUMNS = 5;

export default function AdminInvitesPage() {
  const [invites, setInvites] = React.useState<InviteRow[]>([]);
  const [workspaces, setWorkspaces] = React.useState<WorkspaceLite[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);
  const [search, setSearch] = React.useState('');
  const [roleFilter, setRoleFilter] = React.useState(ALL);
  const [statusFilter, setStatusFilter] = React.useState(ALL);
  const [inviteOpen, setInviteOpen] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [inviteData, workspaceData] = await Promise.all([
        api.get<InviteRow[]>('/api/admin/workspace-invitations'),
        api.get<WorkspaceLite[]>('/api/admin/workspaces'),
      ]);
      // This page is about invitations an administrator sent. Requests to join a
      // workspace live in the same table but belong to the principal who reviews them.
      setInvites((Array.isArray(inviteData) ? inviteData : []).filter(isPlatformInvitation));
      setWorkspaces((Array.isArray(workspaceData) ? workspaceData : []).map((w) => ({ id: w.id, name: w.name })));
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return invites.filter((i) => {
      const matchesText = !q || `${i.email} ${i.name ?? ''} ${i.workspaceName ?? ''}`.toLowerCase().includes(q);
      const matchesRole = roleFilter === ALL || normalizeRole(i.role) === roleFilter;
      const matchesStatus = statusFilter === ALL || i.status.toUpperCase() === statusFilter;
      return matchesText && matchesRole && matchesStatus;
    });
  }, [invites, search, roleFilter, statusFilter]);

  const waiting = invites.filter((i) => i.status.toUpperCase() === 'PENDING').length;

  return (
    <>
      <PageHeader
        title="Invitations"
        description={
          // Not just `loading`: on a failed load the list is empty, and a count
          // derived from it would state a figure the server never returned.
          loading || error
            ? 'People invited to the platform by an administrator.'
            : `${pluralize(invites.length, 'invitation')} sent, ${formatNumber(waiting)} still waiting to be used.`
        }
        actions={
          <Button onClick={() => setInviteOpen(true)}>
            <UserPlus />
            Invite someone
          </Button>
        }
      />

      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search by email, name or workspace" />
        <Select value={roleFilter} onValueChange={setRoleFilter}>
          <SelectTrigger className="w-40" size="sm" aria-label="Filter by role">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All roles</SelectItem>
            {ROLE_OPTIONS.map((r) => (
              <SelectItem key={r.value} value={r.value}>
                {r.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-36" size="sm" aria-label="Filter by status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All statuses</SelectItem>
            <SelectItem value="PENDING">Invited</SelectItem>
            <SelectItem value="EXPIRED">Expired</SelectItem>
            <SelectItem value="ACCEPTED">Accepted</SelectItem>
          </SelectContent>
        </Select>
        <Button variant="ghost" size="icon" onClick={() => void load()} aria-label="Refresh" className="ml-auto">
          <RotateCw className={loading ? 'animate-spin' : undefined} />
        </Button>
      </Toolbar>

      {error && !loading ? (
        <TableFrame>
          <ErrorState error={error} title="Invitations didn’t load" onRetry={() => void load()} />
        </TableFrame>
      ) : (
        <TableFrame>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">Person</TableHead>
                <TableHead>Role</TableHead>
                <TableHead className="hidden md:table-cell">Workspace</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden pr-4 sm:table-cell">Sent</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableLoadingRows columns={COLUMNS} />
              ) : filtered.length === 0 ? (
                invites.length === 0 ? (
                  <TableEmptyRow
                    columns={COLUMNS}
                    title="No invitations sent"
                    description="Invite a principal, teacher or student by email. They get an account and a temporary password."
                    action={
                      <Button variant="outline" onClick={() => setInviteOpen(true)}>
                        <Mail />
                        Invite someone
                      </Button>
                    }
                  />
                ) : (
                  <TableEmptyRow
                    columns={COLUMNS}
                    title="No invitations match"
                    description="Try a different search, or clear the role and status filters."
                    action={
                      <Button
                        variant="ghost"
                        onClick={() => {
                          setSearch('');
                          setRoleFilter(ALL);
                          setStatusFilter(ALL);
                        }}
                      >
                        Clear filters
                      </Button>
                    }
                  />
                )
              ) : (
                filtered.map((i) => (
                  <TableRow key={i.id}>
                    <TableCell className="max-w-[20rem] pl-4">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{i.name ?? i.email}</p>
                        {i.name && <p className="truncate text-xs text-muted-foreground">{i.email}</p>}
                      </div>
                    </TableCell>
                    <TableCell>{i.role ? roleName(i.role) : '—'}</TableCell>
                    <TableCell className="hidden max-w-[16rem] truncate md:table-cell">
                      {i.workspaceName ?? <span className="text-muted-foreground">No workspace</span>}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col items-start gap-1">
                        <InviteStatusBadge status={i.status} />
                        {i.accountStatus === 'ACTIVE' && i.status.toUpperCase() !== 'ACCEPTED' && (
                          <span className="text-xs text-muted-foreground">Already signed in</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="hidden pr-4 text-muted-foreground sm:table-cell">
                      <RelativeTime value={i.createdAt} />
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableFrame>
      )}

      <p className="mt-4 text-xs text-muted-foreground">
        People asking to join a workspace with its join code are reviewed by that workspace’s principal. They appear
        under{' '}
        <Link href="/admin/workspace-invitations" className="underline underline-offset-4 hover:text-foreground">
          workspace invitations
        </Link>
        .
      </p>

      <SendInviteDialog
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        workspaces={workspaces}
        onSent={() => void load()}
      />
    </>
  );
}
