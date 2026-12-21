'use client';

import * as React from 'react';
import { MoreHorizontal, Pencil, RotateCw, Trash2, UserMinus, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { SendInviteDialog } from '@/components/admin/invite-dialog';
import { RelativeTime } from '@/components/app/relative-time';
import {
  normalizeRole,
  normalizeStatus,
  roleName,
  ROLE_OPTIONS,
  USER_STATUS_OPTIONS,
  type PlatformRole,
} from '@/components/admin/roles';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { TableEmptyRow, TableFrame, TableLoadingRows } from '@/components/app/data-table';
import { PageHeader } from '@/components/app/page-header';
import { ErrorState } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { SearchInput, Toolbar } from '@/components/app/toolbar';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Spinner } from '@/components/ui/spinner';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '@/lib/api';
import { initialsFor } from '@/lib/client-auth';
import { getUserFriendlyErrorMessage } from '@/lib/error-handler';
import { formatNumber, pluralize } from '@/lib/format';

type AdminUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  isActive: boolean;
  workspaceId: string | null;
  createdAt: string;
  memberships?: { workspaceId: string }[];
};

type WorkspaceLite = { id: string; name: string };

const ALL = '__all__';
const PAGE_SIZE = 25;
const COLUMNS = 7;

export default function AdminUsersPage() {
  const [users, setUsers] = React.useState<AdminUser[]>([]);
  const [workspaces, setWorkspaces] = React.useState<WorkspaceLite[]>([]);
  const [selfId, setSelfId] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);

  const [search, setSearch] = React.useState('');
  const [roleFilter, setRoleFilter] = React.useState(ALL);
  const [statusFilter, setStatusFilter] = React.useState(ALL);
  const [page, setPage] = React.useState(1);

  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [bulk, setBulk] = React.useState<'activate' | 'deactivate' | 'delete' | null>(null);

  const [inviteOpen, setInviteOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<AdminUser | null>(null);
  const [toToggle, setToToggle] = React.useState<AdminUser | null>(null);
  const [toDelete, setToDelete] = React.useState<AdminUser | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [userData, workspaceData] = await Promise.all([
        api.get<AdminUser[]>('/api/proxy/api/admin/users'),
        api.get<WorkspaceLite[]>('/api/admin/workspaces'),
      ]);
      setUsers(Array.isArray(userData) ? userData : []);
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

  React.useEffect(() => {
    let cancelled = false;
    api
      .get<{ id: string }>('/api/proxy/api/admin/profile')
      .then((profile) => {
        if (!cancelled) setSelfId(profile?.id ?? null);
      })
      .catch(() => {
        /* The page works without knowing which account is mine. */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  React.useEffect(() => {
    setPage(1);
  }, [search, roleFilter, statusFilter]);

  const workspaceById = React.useMemo(() => new Map(workspaces.map((w) => [w.id, w.name])), [workspaces]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      const matchesText = !q || `${u.name} ${u.email} ${u.id}`.toLowerCase().includes(q);
      const matchesRole = roleFilter === ALL || normalizeRole(u.role) === roleFilter;
      const matchesStatus = statusFilter === ALL || normalizeStatus(u.status, u.isActive) === statusFilter;
      return matchesText && matchesRole && matchesStatus;
    });
  }, [users, search, roleFilter, statusFilter]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visible = React.useMemo(
    () => filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE),
    [filtered, currentPage]
  );

  // Your own account is never part of a bulk action. The row menu already refuses
  // deactivating or deleting yourself, but the checkbox did not, so selecting the
  // page and pressing Delete took the administrator doing it out with everyone else.
  // The server refuses it too (CANNOT_MODIFY_SELF); this keeps the UI from offering it.
  const selectable = React.useMemo(() => visible.filter((u) => u.id !== selfId), [visible, selfId]);
  const selectedOnPage = selectable.filter((u) => selected.has(u.id));
  const allOnPageSelected = selectable.length > 0 && selectedOnPage.length === selectable.length;

  function toggleRow(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function togglePage() {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allOnPageSelected) selectable.forEach((u) => next.delete(u.id));
      else selectable.forEach((u) => next.add(u.id));
      return next;
    });
  }

  function workspacesFor(user: AdminUser): string[] {
    const ids = user.memberships?.length
      ? user.memberships.map((m) => m.workspaceId)
      : user.workspaceId
        ? [user.workspaceId]
        : [];
    return ids.map((id) => workspaceById.get(id)).filter((n): n is string => Boolean(n));
  }

  async function setUserStatus(user: AdminUser, status: 'ACTIVE' | 'INACTIVE') {
    try {
      await api.patch(`/api/proxy/api/admin/users/${user.id}`, { status });
      setUsers((prev) =>
        prev.map((u) => (u.id === user.id ? { ...u, status, isActive: status === 'ACTIVE' } : u))
      );
      toast.success(
        status === 'ACTIVE' ? `${user.name} can sign in again` : `${user.name} can no longer sign in`
      );
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: 'update' }));
      throw err;
    }
  }

  async function deleteUser(user: AdminUser) {
    try {
      await api.delete(`/api/proxy/api/admin/users/${user.id}`);
      setUsers((prev) =>
        prev.map((u) => (u.id === user.id ? { ...u, status: 'INACTIVE', isActive: false } : u))
      );
      toast.success(`${user.name} deleted`, {
        description: 'The account is disabled and stays listed as inactive so its history survives.',
      });
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: 'delete' }));
      throw err;
    }
  }

  async function runBulk(kind: 'activate' | 'deactivate' | 'delete') {
    // Defensive: selfId resolves a moment after the table, so a row could have been
    // ticked before the checkbox knew to refuse it.
    const ids = Array.from(selected).filter((id) => id !== selfId);
    if (ids.length === 0) {
      setSelected(new Set());
      return;
    }
    const results = await Promise.allSettled(
      ids.map((id) =>
        kind === 'delete'
          ? api.delete(`/api/proxy/api/admin/users/${id}`)
          : api.patch(`/api/proxy/api/admin/users/${id}`, { status: kind === 'activate' ? 'ACTIVE' : 'INACTIVE' })
      )
    );
    const failed = results.filter((r) => r.status === 'rejected').length;
    setSelected(new Set());
    await load();
    if (failed === 0) {
      toast.success(
        kind === 'delete'
          ? `${pluralize(ids.length, 'account')} deleted`
          : kind === 'activate'
            ? `${pluralize(ids.length, 'account')} activated`
            : `${pluralize(ids.length, 'account')} deactivated`
      );
    } else {
      toast.error(`${failed} of ${ids.length} could not be updated. The rest went through.`);
    }
  }

  const invitedCount = users.filter((u) => normalizeStatus(u.status, u.isActive) === 'INVITED').length;

  return (
    <>
      <PageHeader
        title="Users"
        description={
          // Not just `loading`: on a failed load the list is empty, and a count
          // derived from it would state a figure the server never returned.
          loading || error
            ? 'Everyone with an EDUsphere account.'
            : `${pluralize(users.length, 'account')} across all workspaces${invitedCount ? `, ${formatNumber(invitedCount)} still invited` : ''}.`
        }
        actions={
          <Button onClick={() => setInviteOpen(true)}>
            <UserPlus />
            Invite someone
          </Button>
        }
      />

      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search by name, email or ID" />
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
            {USER_STATUS_OPTIONS.map((s) => (
              <SelectItem key={s.value} value={s.value}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="ghost" size="icon" onClick={() => void load()} aria-label="Refresh" className="ml-auto">
          <RotateCw className={loading ? 'animate-spin' : undefined} />
        </Button>
      </Toolbar>

      {selected.size > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border bg-muted/30 px-3 py-2">
          <span className="text-sm font-medium">{pluralize(selected.size, 'account')} selected</span>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => setBulk('activate')}>
              Activate
            </Button>
            <Button size="sm" variant="outline" onClick={() => setBulk('deactivate')}>
              Deactivate
            </Button>
            <Button size="sm" variant="destructive" onClick={() => setBulk('delete')}>
              Delete
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
              Clear
            </Button>
          </div>
        </div>
      )}

      {error && !loading ? (
        <TableFrame>
          <ErrorState error={error} title="Users didn’t load" onRetry={() => void load()} />
        </TableFrame>
      ) : (
        <TableFrame>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-10 pl-4">
                  <Checkbox
                    checked={allOnPageSelected}
                    onCheckedChange={togglePage}
                    disabled={selectable.length === 0}
                    aria-label="Select all users on this page"
                  />
                </TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden lg:table-cell">Workspaces</TableHead>
                <TableHead className="hidden md:table-cell">Joined</TableHead>
                <TableHead className="w-12 pr-4" aria-label="Actions" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableLoadingRows columns={COLUMNS} />
              ) : visible.length === 0 ? (
                users.length === 0 ? (
                  <TableEmptyRow
                    columns={COLUMNS}
                    title="No accounts yet"
                    description="Invite a principal to start a workspace, or a platform admin to help you run EDUsphere."
                    action={
                      <Button variant="outline" onClick={() => setInviteOpen(true)}>
                        <UserPlus />
                        Invite someone
                      </Button>
                    }
                  />
                ) : (
                  <TableEmptyRow
                    columns={COLUMNS}
                    title="No accounts match"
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
                visible.map((u) => {
                  const status = normalizeStatus(u.status, u.isActive);
                  const names = workspacesFor(u);
                  const isSelf = selfId !== null && u.id === selfId;
                  return (
                    <TableRow key={u.id} data-state={selected.has(u.id) ? 'selected' : undefined}>
                      <TableCell className="pl-4">
                        <Checkbox
                          checked={selected.has(u.id)}
                          onCheckedChange={() => toggleRow(u.id)}
                          disabled={isSelf}
                          aria-label={isSelf ? 'Your own account cannot be selected' : `Select ${u.name}`}
                        />
                      </TableCell>
                      {/* An explicit max-width is what makes `truncate` work in an
                          auto-layout table: without it the column grows to the widest
                          value, and one unbreakable address (a long email with no
                          spaces) pushed role, status and the row menu off-screen
                          even at 1440 px. */}
                      <TableCell className="max-w-[20rem]">
                        <div className="flex items-center gap-3">
                          <Avatar className="size-7 shrink-0 rounded-md">
                            <AvatarFallback className="rounded-md text-[11px]">{initialsFor(u.name)}</AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="truncate font-medium">
                              {u.name}
                              {isSelf && <span className="ml-2 text-xs text-muted-foreground">You</span>}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>{roleName(u.role)}</TableCell>
                      <TableCell>
                        <StatusBadge status={status.toLowerCase()} />
                      </TableCell>
                      <TableCell className="hidden max-w-[16rem] lg:table-cell">
                        {names.length === 0 ? (
                          <span className="text-muted-foreground">None</span>
                        ) : (
                          // `block`, so the truncation the max-width allows actually applies.
                          <span className="block truncate">
                            {names[0]}
                            {names.length > 1 && (
                              <span className="text-muted-foreground"> +{names.length - 1}</span>
                            )}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground md:table-cell">
                        <RelativeTime value={u.createdAt} />
                      </TableCell>
                      <TableCell className="pr-4 text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${u.name}`}>
                              <MoreHorizontal />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onSelect={() => setEditing(u)}>
                              <Pencil />
                              Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem disabled={isSelf} onSelect={() => setToToggle(u)}>
                              {status === 'ACTIVE' ? <UserMinus /> : <UserPlus />}
                              {status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem variant="destructive" disabled={isSelf} onSelect={() => setToDelete(u)}>
                              <Trash2 />
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableFrame>
      )}

      {!loading && !error && filtered.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground tabular">
            Showing {formatNumber((currentPage - 1) * PAGE_SIZE + 1)}–
            {formatNumber(Math.min(currentPage * PAGE_SIZE, filtered.length))} of {formatNumber(filtered.length)}
          </p>
          {pageCount > 1 && (
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage === 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <span className="text-xs text-muted-foreground tabular">
                Page {currentPage} of {pageCount}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage === pageCount}
                onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
              >
                Next
              </Button>
            </div>
          )}
        </div>
      )}

      <SendInviteDialog
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        workspaces={workspaces}
        onSent={() => void load()}
      />

      <EditUserSheet
        user={editing}
        workspaces={workspaces}
        onClose={() => setEditing(null)}
        onSaved={() => void load()}
      />

      <ConfirmDialog
        open={toToggle !== null}
        onOpenChange={(open) => !open && setToToggle(null)}
        title={
          toToggle && normalizeStatus(toToggle.status, toToggle.isActive) === 'ACTIVE'
            ? `Deactivate ${toToggle.name}?`
            : `Activate ${toToggle?.name}?`
        }
        description={
          toToggle && normalizeStatus(toToggle.status, toToggle.isActive) === 'ACTIVE'
            ? 'They won’t be able to sign in until you activate them again. Their work and history stay.'
            : toToggle && normalizeStatus(toToggle.status, toToggle.isActive) === 'INVITED'
              ? 'They’ll be able to sign in with the temporary password from their invitation.'
              : 'They’ll be able to sign in again with their existing password.'
        }
        confirmLabel={
          toToggle && normalizeStatus(toToggle.status, toToggle.isActive) === 'ACTIVE' ? 'Deactivate' : 'Activate'
        }
        destructive={toToggle ? normalizeStatus(toToggle.status, toToggle.isActive) === 'ACTIVE' : false}
        onConfirm={async () => {
          if (!toToggle) return;
          const status = normalizeStatus(toToggle.status, toToggle.isActive) === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
          await setUserStatus(toToggle, status);
        }}
      />

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={`Delete ${toDelete?.name}?`}
        description="They are signed out and can’t sign in again. Exams, results and audit records they appear in are kept, so the account stays listed as inactive. This can’t be undone."
        confirmLabel="Delete account"
        destructive
        onConfirm={async () => {
          if (toDelete) await deleteUser(toDelete);
        }}
      />

      <ConfirmDialog
        open={bulk !== null}
        onOpenChange={(open) => !open && setBulk(null)}
        title={
          bulk === 'delete'
            ? `Delete ${pluralize(selected.size, 'account')}?`
            : bulk === 'activate'
              ? `Activate ${pluralize(selected.size, 'account')}?`
              : `Deactivate ${pluralize(selected.size, 'account')}?`
        }
        description={
          bulk === 'delete'
            ? 'Each account is signed out and can’t sign in again. Their records are kept and they stay listed as inactive. This can’t be undone.'
            : bulk === 'activate'
              ? 'Everyone selected will be able to sign in.'
              : 'Nobody selected will be able to sign in until you activate them again.'
        }
        confirmLabel={bulk === 'delete' ? 'Delete accounts' : bulk === 'activate' ? 'Activate' : 'Deactivate'}
        destructive={bulk === 'delete' || bulk === 'deactivate'}
        onConfirm={async () => {
          if (bulk) await runBulk(bulk);
        }}
      />
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Edit user                                                                   */
/* -------------------------------------------------------------------------- */

function EditUserSheet({
  user,
  workspaces,
  onClose,
  onSaved,
}: {
  user: AdminUser | null;
  workspaces: WorkspaceLite[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [role, setRole] = React.useState<PlatformRole>('student');
  const [status, setStatus] = React.useState('ACTIVE');
  const [workspaceIds, setWorkspaceIds] = React.useState<string[]>([]);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!user) return;
    setName(user.name ?? '');
    setEmail(user.email ?? '');
    setRole(normalizeRole(user.role));
    setStatus(normalizeStatus(user.status, user.isActive));
    setWorkspaceIds(
      user.memberships?.length
        ? user.memberships.map((m) => m.workspaceId)
        : user.workspaceId
          ? [user.workspaceId]
          : []
    );
    setError(null);
  }, [user]);

  function toggleWorkspace(id: string) {
    setWorkspaceIds((prev) => (prev.includes(id) ? prev.filter((w) => w !== id) : [...prev, id]));
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!user) return;

    const originalIds = user.memberships?.length
      ? user.memberships.map((m) => m.workspaceId)
      : user.workspaceId
        ? [user.workspaceId]
        : [];
    const sameWorkspaces =
      originalIds.length === workspaceIds.length && originalIds.every((id) => workspaceIds.includes(id));

    // Only send what changed: the endpoint rewrites memberships and clears the
    // principal of a workspace whenever a role is present in the payload.
    const payload: Record<string, unknown> = {};
    if (name.trim() !== user.name) payload.name = name.trim();
    if (email.trim() !== user.email) payload.email = email.trim();
    if (role !== normalizeRole(user.role)) payload.role = role;
    if (status !== normalizeStatus(user.status, user.isActive)) payload.status = status;
    if (!sameWorkspaces) payload.workspaceIds = workspaceIds;

    if (Object.keys(payload).length === 0) {
      onClose();
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await api.put(`/api/proxy/api/admin/users/${user.id}`, payload);
      toast.success(`${name.trim() || user.name} updated`);
      onSaved();
      onClose();
    } catch (err) {
      const message = getUserFriendlyErrorMessage(err, { action: 'update' });
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet open={user !== null} onOpenChange={(open) => !open && !saving && onClose()}>
      <SheetContent className="w-full gap-0 sm:max-w-md">
        {user && (
          <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
            <SheetHeader className="border-b p-4 md:p-5">
              <SheetTitle>Edit {user.name}</SheetTitle>
              <SheetDescription>
                <span className="font-mono text-xs">{user.id}</span> · joined{' '}
                <RelativeTime value={user.createdAt} />
              </SheetDescription>
            </SheetHeader>

            <div className="min-h-0 flex-1 overflow-y-auto p-4 md:p-5">
              <FieldGroup className="gap-4">
                <Field>
                  <FieldLabel htmlFor="edit-name">Full name</FieldLabel>
                  <Input id="edit-name" required value={name} onChange={(e) => setName(e.target.value)} />
                </Field>
                <Field>
                  <FieldLabel htmlFor="edit-email">Email</FieldLabel>
                  <Input
                    id="edit-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                  <FieldDescription>They sign in with this address.</FieldDescription>
                </Field>
                <Field>
                  <FieldLabel htmlFor="edit-role">Role</FieldLabel>
                  <Select value={role} onValueChange={(v) => setRole(v as PlatformRole)}>
                    <SelectTrigger id="edit-role" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ROLE_OPTIONS.map((r) => (
                        <SelectItem key={r.value} value={r.value}>
                          {r.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldDescription>Changing a role changes what they can open everywhere.</FieldDescription>
                </Field>
                <Field>
                  <FieldLabel htmlFor="edit-status">Status</FieldLabel>
                  <Select value={status} onValueChange={setStatus}>
                    <SelectTrigger id="edit-status" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {USER_STATUS_OPTIONS.map((s) => (
                        <SelectItem key={s.value} value={s.value}>
                          {s.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldDescription>Only active accounts can sign in.</FieldDescription>
                </Field>
                <Field>
                  <FieldLabel>Workspaces</FieldLabel>
                  {workspaces.length === 0 ? (
                    <p className="rounded-lg border px-3 py-2.5 text-sm text-muted-foreground">
                      No active workspaces yet.
                    </p>
                  ) : (
                    <div className="max-h-56 overflow-y-auto rounded-lg border">
                      <ul className="divide-y">
                        {workspaces.map((w) => (
                          <li key={w.id}>
                            <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm hover:bg-accent/50">
                              <Checkbox
                                checked={workspaceIds.includes(w.id)}
                                onCheckedChange={() => toggleWorkspace(w.id)}
                                aria-label={`Member of ${w.name}`}
                              />
                              <span className="min-w-0 truncate">{w.name}</span>
                            </label>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <FieldDescription>The first one selected becomes their default workspace.</FieldDescription>
                </Field>
              </FieldGroup>

              {error && (
                <p role="alert" className="mt-4 text-sm text-destructive">
                  {error}
                </p>
              )}
            </div>

            <SheetFooter className="flex-row justify-end border-t p-4 md:p-5">
              <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Spinner />}
                Save changes
              </Button>
            </SheetFooter>
          </form>
        )}
      </SheetContent>
    </Sheet>
  );
}
