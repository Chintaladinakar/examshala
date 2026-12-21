'use client';

import * as React from 'react';
import Link from 'next/link';
import { RotateCw } from 'lucide-react';
import {
  INVITE_STATUS_OPTIONS,
  InviteStatusBadge,
  isAdmissionRequest,
  type InviteRow,
} from '@/components/admin/invite-status';
import { RelativeTime } from '@/components/app/relative-time';
import { roleName } from '@/components/admin/roles';
import { TableEmptyRow, TableFrame, TableLoadingRows } from '@/components/app/data-table';
import { PageHeader } from '@/components/app/page-header';
import { ErrorState } from '@/components/app/states';
import { SearchInput, Toolbar } from '@/components/app/toolbar';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '@/lib/api';
import { formatNumber, pluralize } from '@/lib/format';

const ALL = '__all__';
const NO_WORKSPACE = '__none__';
const COLUMNS = 5;

export default function AdminWorkspaceInvitationsPage() {
  const [invites, setInvites] = React.useState<InviteRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);
  const [search, setSearch] = React.useState('');
  const [workspaceFilter, setWorkspaceFilter] = React.useState(ALL);
  const [statusFilter, setStatusFilter] = React.useState(ALL);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<InviteRow[]>('/api/admin/workspace-invitations');
      setInvites(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const workspaces = React.useMemo(() => {
    const map = new Map<string, string>();
    invites.forEach((i) => {
      if (i.workspaceId && i.workspaceName) map.set(i.workspaceId, i.workspaceName);
    });
    return Array.from(map, ([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [invites]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return invites.filter((i) => {
      const matchesText = !q || `${i.email} ${i.name ?? ''} ${i.workspaceName ?? ''}`.toLowerCase().includes(q);
      const matchesWorkspace =
        workspaceFilter === ALL ||
        (workspaceFilter === NO_WORKSPACE ? !i.workspaceId : i.workspaceId === workspaceFilter);
      const matchesStatus = statusFilter === ALL || i.status.toUpperCase() === statusFilter;
      return matchesText && matchesWorkspace && matchesStatus;
    });
  }, [invites, search, workspaceFilter, statusFilter]);

  const awaiting = invites.filter((i) => isAdmissionRequest(i)).length;

  return (
    <>
      <PageHeader
        title="Workspace invitations"
        description={
          // Not just `loading`: on a failed load the list is empty, and a count
          // derived from it would state a figure the server never returned.
          loading || error
            ? 'Every invitation and join request across all workspaces.'
            : `${pluralize(invites.length, 'record')} across all workspaces, ${formatNumber(awaiting)} waiting on a principal.`
        }
        actions={
          <Button variant="outline" onClick={() => void load()}>
            <RotateCw className={loading ? 'animate-spin' : undefined} />
            Refresh
          </Button>
        }
      />

      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search by person or workspace" />
        <Select value={workspaceFilter} onValueChange={setWorkspaceFilter}>
          <SelectTrigger className="w-48" size="sm" aria-label="Filter by workspace">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All workspaces</SelectItem>
            <SelectItem value={NO_WORKSPACE}>No workspace</SelectItem>
            {workspaces.map((w) => (
              <SelectItem key={w.id} value={w.id}>
                {w.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-44" size="sm" aria-label="Filter by status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All statuses</SelectItem>
            {INVITE_STATUS_OPTIONS.map((s) => (
              <SelectItem key={s.value} value={s.value}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Toolbar>

      {error && !loading ? (
        <TableFrame>
          <ErrorState error={error} title="This ledger didn’t load" onRetry={() => void load()} />
        </TableFrame>
      ) : (
        <TableFrame>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">Person</TableHead>
                <TableHead>Workspace</TableHead>
                <TableHead className="hidden md:table-cell">Role</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden pr-4 sm:table-cell">Created</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableLoadingRows columns={COLUMNS} />
              ) : filtered.length === 0 ? (
                invites.length === 0 ? (
                  <TableEmptyRow
                    columns={COLUMNS}
                    title="Nothing here yet"
                    description="Invitations you send and requests people make with a workspace join code both show up here."
                  />
                ) : (
                  <TableEmptyRow
                    columns={COLUMNS}
                    title="Nothing matches"
                    description="Try a different search, or clear the workspace and status filters."
                    action={
                      <Button
                        variant="ghost"
                        onClick={() => {
                          setSearch('');
                          setWorkspaceFilter(ALL);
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
                    <TableCell className="max-w-[16rem] truncate">
                      {i.workspaceName ?? <span className="text-muted-foreground">No workspace</span>}
                    </TableCell>
                    <TableCell className="hidden md:table-cell">{i.role ? roleName(i.role) : '—'}</TableCell>
                    <TableCell>
                      <InviteStatusBadge status={i.status} />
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

      <p className="mt-4 max-w-[70ch] text-xs text-muted-foreground">
        Two things land in this ledger. An <span className="text-foreground">invitation</span> is sent from{' '}
        <Link href="/admin/invites" className="underline underline-offset-4 hover:text-foreground">
          invitations
        </Link>{' '}
        and waits for the person to sign in. A row <span className="text-foreground">awaiting approval</span> is
        someone who used a workspace join code; the principal of that workspace approves or rejects it, not you.
      </p>
    </>
  );
}
