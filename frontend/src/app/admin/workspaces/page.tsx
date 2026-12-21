'use client';

import * as React from 'react';
import { Building2, MoreHorizontal, PauseCircle, PlayCircle, Plus, RotateCw } from 'lucide-react';
import { toast } from 'sonner';
import { prettyAction } from '@/components/admin/audit';
import { RelativeTime } from '@/components/app/relative-time';
import { normalizeRole } from '@/components/admin/roles';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { TableEmptyRow, TableFrame, TableLoadingRows } from '@/components/app/data-table';
import { PageHeader } from '@/components/app/page-header';
import { DetailList } from '@/components/app/panel';
import { ErrorState } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { SearchInput, Toolbar } from '@/components/app/toolbar';
import { Button } from '@/components/ui/button';
import { CopyButton } from '@/components/ui/copy-button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '@/lib/api';
import { getUserFriendlyErrorMessage } from '@/lib/error-handler';
import { formatNumber, pluralize } from '@/lib/format';

type WorkspaceRow = {
  id: string;
  name: string;
  principal: string | null;
  principalEmail: string | null;
  teachersCount: number;
  studentsCount: number;
  memberCount: number;
  createdAt: string;
  status: string;
};

type WorkspaceDetail = {
  id: string;
  name: string;
  code: string | null;
  createdAt: string;
  status: string;
  principalId: string | null;
  principalName: string | null;
  principalEmail: string | null;
  principalPhone: string | null;
  institutionType: string | null;
  city: string | null;
  state: string | null;
  stats: {
    members: number;
    teachers: number;
    students: number;
    classes: number;
    subjects: number;
    exams: number;
    assignments: number;
  };
  activity: { id: string; action: string; user: string; timestamp: string }[];
};

const ALL = '__all__';
const COLUMNS = 6;

export default function AdminWorkspacesPage() {
  const [workspaces, setWorkspaces] = React.useState<WorkspaceRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState(ALL);

  const [createOpen, setCreateOpen] = React.useState(false);
  const [detailId, setDetailId] = React.useState<string | null>(null);
  const [toToggle, setToToggle] = React.useState<WorkspaceRow | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<WorkspaceRow[]>('/api/admin/workspaces');
      setWorkspaces(Array.isArray(data) ? data : []);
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
    return workspaces.filter((w) => {
      const matchesText = !q || `${w.name} ${w.id} ${w.principal ?? ''}`.toLowerCase().includes(q);
      const matchesStatus = statusFilter === ALL || (w.status || '').toUpperCase() === statusFilter;
      return matchesText && matchesStatus;
    });
  }, [workspaces, search, statusFilter]);

  async function setStatus(workspace: WorkspaceRow, action: 'suspend' | 'activate') {
    try {
      const res = await api.patch<{ status: string }>('/api/admin/workspaces', {
        workspaceId: workspace.id,
        action,
      });
      setWorkspaces((prev) =>
        prev.map((w) => (w.id === workspace.id ? { ...w, status: res?.status ?? w.status } : w))
      );
      toast.success(
        action === 'suspend' ? `${workspace.name} is suspended` : `${workspace.name} is active again`
      );
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: 'update' }));
      throw err;
    }
  }

  const suspended = workspaces.filter((w) => (w.status || '').toUpperCase() === 'SUSPENDED').length;

  return (
    <>
      <PageHeader
        title="Workspaces"
        description={
          // Not just `loading`: on a failed load the list is empty, and a count
          // derived from it would state a figure the server never returned.
          loading || error
            ? 'Every institution running on EDUsphere.'
            : `${pluralize(workspaces.length, 'institution')}${suspended ? `, ${formatNumber(suspended)} suspended` : ''}.`
        }
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus />
            Create workspace
          </Button>
        }
      />

      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search by name, ID or principal" />
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-36" size="sm" aria-label="Filter by status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All statuses</SelectItem>
            <SelectItem value="ACTIVE">Active</SelectItem>
            <SelectItem value="SUSPENDED">Suspended</SelectItem>
          </SelectContent>
        </Select>
        <Button variant="ghost" size="icon" onClick={() => void load()} aria-label="Refresh" className="ml-auto">
          <RotateCw className={loading ? 'animate-spin' : undefined} />
        </Button>
      </Toolbar>

      {error && !loading ? (
        <TableFrame>
          <ErrorState error={error} title="Workspaces didn’t load" onRetry={() => void load()} />
        </TableFrame>
      ) : (
        <TableFrame>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">Workspace</TableHead>
                <TableHead>Principal</TableHead>
                <TableHead className="hidden md:table-cell">Members</TableHead>
                <TableHead className="hidden lg:table-cell">Created</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-12 pr-4" aria-label="Actions" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableLoadingRows columns={COLUMNS} />
              ) : filtered.length === 0 ? (
                workspaces.length === 0 ? (
                  <TableEmptyRow
                    columns={COLUMNS}
                    title="No workspaces yet"
                    description="Approve a workspace request, or create one here and assign its principal."
                    action={
                      <Button variant="outline" onClick={() => setCreateOpen(true)}>
                        <Building2 />
                        Create workspace
                      </Button>
                    }
                  />
                ) : (
                  <TableEmptyRow
                    columns={COLUMNS}
                    title="No workspaces match"
                    description="Try a different search, or clear the status filter."
                    action={
                      <Button
                        variant="ghost"
                        onClick={() => {
                          setSearch('');
                          setStatusFilter(ALL);
                        }}
                      >
                        Clear filters
                      </Button>
                    }
                  />
                )
              ) : (
                filtered.map((w) => {
                  const isActive = (w.status || '').toUpperCase() !== 'SUSPENDED';
                  return (
                    <TableRow key={w.id}>
                      {/* max-width, not just `truncate`: an auto-layout table grows the
                          column to its widest value, and a long institution name pushed
                          members, status and the row menu off-screen at 1440 px. */}
                      <TableCell className="max-w-[24rem] pl-4">
                        <button
                          type="button"
                          onClick={() => setDetailId(w.id)}
                          className="block w-full min-w-0 text-left outline-none focus-visible:underline"
                        >
                          <span className="block truncate font-medium hover:underline">{w.name}</span>
                          <span className="block truncate font-mono text-xs text-muted-foreground">{w.id}</span>
                        </button>
                      </TableCell>
                      <TableCell className="max-w-[16rem]">
                        {w.principal ? (
                          <div className="min-w-0">
                            <p className="truncate">{w.principal}</p>
                            {w.principalEmail && (
                              <p className="truncate text-xs text-muted-foreground">{w.principalEmail}</p>
                            )}
                          </div>
                        ) : (
                          <span className="text-muted-foreground">Not assigned</span>
                        )}
                      </TableCell>
                      <TableCell className="hidden md:table-cell">
                        <span className="tabular">
                          {formatNumber(w.studentsCount)} students · {formatNumber(w.teachersCount)} teachers
                        </span>
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground lg:table-cell">
                        <RelativeTime value={w.createdAt} />
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={isActive ? 'active' : 'suspended'} />
                      </TableCell>
                      <TableCell className="pr-4 text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${w.name}`}>
                              <MoreHorizontal />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onSelect={() => setDetailId(w.id)}>
                              <Building2 />
                              View details
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              variant={isActive ? 'destructive' : 'default'}
                              onSelect={() => setToToggle(w)}
                            >
                              {isActive ? <PauseCircle /> : <PlayCircle />}
                              {isActive ? 'Suspend' : 'Reactivate'}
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

      <WorkspaceDetailSheet
        workspaceId={detailId}
        onClose={() => setDetailId(null)}
        onToggle={(detail) => {
          const row = workspaces.find((w) => w.id === detail.id);
          if (row) setToToggle(row);
        }}
      />

      <CreateWorkspaceDialog open={createOpen} onOpenChange={setCreateOpen} onCreated={() => void load()} />

      <ConfirmDialog
        open={toToggle !== null}
        onOpenChange={(open) => !open && setToToggle(null)}
        title={
          toToggle && (toToggle.status || '').toUpperCase() !== 'SUSPENDED'
            ? `Suspend ${toToggle.name}?`
            : `Reactivate ${toToggle?.name}?`
        }
        description={
          toToggle && (toToggle.status || '').toUpperCase() !== 'SUSPENDED'
            ? `Everyone in this workspace is signed out of it and cannot sign in again until you reactivate it — that is ${pluralize(toToggle.memberCount, 'member')}, including exams in progress. Nothing is deleted.`
            : 'Members will be able to sign in to this workspace again. Nothing else changes.'
        }
        confirmLabel={
          toToggle && (toToggle.status || '').toUpperCase() !== 'SUSPENDED' ? 'Suspend workspace' : 'Reactivate'
        }
        destructive={toToggle ? (toToggle.status || '').toUpperCase() !== 'SUSPENDED' : false}
        onConfirm={async () => {
          if (!toToggle) return;
          const action = (toToggle.status || '').toUpperCase() !== 'SUSPENDED' ? 'suspend' : 'activate';
          await setStatus(toToggle, action);
        }}
      />
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Details                                                                     */
/* -------------------------------------------------------------------------- */

function WorkspaceDetailSheet({
  workspaceId,
  onClose,
  onToggle,
}: {
  workspaceId: string | null;
  onClose: () => void;
  onToggle: (detail: WorkspaceDetail) => void;
}) {
  const [detail, setDetail] = React.useState<WorkspaceDetail | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<unknown>(null);

  const load = React.useCallback(async (id: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<WorkspaceDetail>(`/api/admin/workspaces?id=${encodeURIComponent(id)}`);
      setDetail(data);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (!workspaceId) {
      setDetail(null);
      setError(null);
      return;
    }
    void load(workspaceId);
  }, [workspaceId, load]);

  const isActive = detail ? (detail.status || '').toUpperCase() !== 'SUSPENDED' : true;

  return (
    <Sheet open={workspaceId !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full gap-0 sm:max-w-lg">
        <SheetHeader className="border-b p-4 md:p-5">
          <SheetTitle>{detail?.name ?? 'Workspace'}</SheetTitle>
          <SheetDescription>
            {workspaceId && <span className="font-mono text-xs">{workspaceId}</span>}
            {detail?.institutionType ? ` · ${detail.institutionType}` : ''}
          </SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4 md:p-5">
          {loading ? (
            <div className="space-y-3" aria-busy="true" aria-label="Loading">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-4 w-full" />
              ))}
            </div>
          ) : error ? (
            <ErrorState
              error={error}
              title="This workspace didn’t load"
              onRetry={() => workspaceId && void load(workspaceId)}
            />
          ) : detail ? (
            <>
              <DetailList
                items={[
                  { label: 'Status', value: <StatusBadge status={isActive ? 'active' : 'suspended'} /> },
                  {
                    label: 'Join code',
                    value: detail.code ? (
                      <span className="inline-flex items-center gap-1">
                        <span className="font-mono">{detail.code}</span>
                        <CopyButton value={detail.code} size="icon-sm" aria-label="Copy join code" />
                      </span>
                    ) : (
                      <span className="text-muted-foreground">Not generated</span>
                    ),
                  },
                  {
                    label: 'Principal',
                    value: detail.principalName ?? <span className="text-muted-foreground">Not assigned</span>,
                  },
                  {
                    label: 'Contact',
                    value: detail.principalEmail ?? <span className="text-muted-foreground">Not provided</span>,
                  },
                  {
                    label: 'Phone',
                    value: detail.principalPhone ?? <span className="text-muted-foreground">Not provided</span>,
                  },
                  {
                    label: 'Location',
                    value:
                      detail.city || detail.state ? (
                        [detail.city, detail.state].filter(Boolean).join(', ')
                      ) : (
                        <span className="text-muted-foreground">Not provided</span>
                      ),
                  },
                  { label: 'Created', value: <RelativeTime value={detail.createdAt} /> },
                ]}
              />

              <div className="space-y-3">
                <h3 className="text-sm font-medium">Inside this workspace</h3>
                <DetailList
                  items={[
                    { label: 'Members', value: <span className="tabular">{formatNumber(detail.stats.members)}</span> },
                    { label: 'Teachers', value: <span className="tabular">{formatNumber(detail.stats.teachers)}</span> },
                    { label: 'Students', value: <span className="tabular">{formatNumber(detail.stats.students)}</span> },
                    { label: 'Classes', value: <span className="tabular">{formatNumber(detail.stats.classes)}</span> },
                    { label: 'Subjects', value: <span className="tabular">{formatNumber(detail.stats.subjects)}</span> },
                    { label: 'Exams', value: <span className="tabular">{formatNumber(detail.stats.exams)}</span> },
                    {
                      label: 'Assignments',
                      value: <span className="tabular">{formatNumber(detail.stats.assignments)}</span>,
                    },
                  ]}
                />
              </div>

              <div className="space-y-3">
                <h3 className="text-sm font-medium">Recent activity</h3>
                {detail.activity.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Nothing has happened in this workspace yet. Attendance, assignments and feedback show up here.
                  </p>
                ) : (
                  <ul className="divide-y text-sm">
                    {detail.activity.map((a) => (
                      <li key={a.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0">
                        <span className="min-w-0">
                          <span className="block truncate">{prettyAction(a.action)}</span>
                          <span className="block truncate text-xs text-muted-foreground">{a.user}</span>
                        </span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          <RelativeTime value={a.timestamp} />
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          ) : null}
        </div>

        {detail && (
          <SheetFooter className="flex-row justify-end border-t p-4 md:p-5">
            <Button
              type="button"
              variant={isActive ? 'destructive' : 'default'}
              onClick={() => {
                onToggle(detail);
                onClose();
              }}
            >
              {isActive ? <PauseCircle /> : <PlayCircle />}
              {isActive ? 'Suspend workspace' : 'Reactivate workspace'}
            </Button>
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}

/* -------------------------------------------------------------------------- */
/* Create                                                                      */
/* -------------------------------------------------------------------------- */

const NO_PRINCIPAL = '__none__';

function CreateWorkspaceDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}) {
  const [name, setName] = React.useState('');
  const [principalId, setPrincipalId] = React.useState(NO_PRINCIPAL);
  const [principals, setPrincipals] = React.useState<{ id: string; name: string; email: string }[]>([]);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    api
      .get<{ id: string; name: string; email: string; role: string }[]>('/api/proxy/api/admin/users')
      .then((users) => {
        if (cancelled) return;
        setPrincipals(
          (Array.isArray(users) ? users : [])
            .filter((u) => normalizeRole(u.role) === 'principal')
            .map((u) => ({ id: u.id, name: u.name, email: u.email }))
        );
      })
      .catch(() => {
        // The workspace can be created without a principal and assigned later.
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  function close(next: boolean) {
    if (submitting) return;
    onOpenChange(next);
    if (!next) {
      window.setTimeout(() => {
        setName('');
        setPrincipalId(NO_PRINCIPAL);
        setError(null);
      }, 200);
    }
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await api.post('/api/proxy/api/admin/workspaces', {
        name: name.trim(),
        ...(principalId === NO_PRINCIPAL ? {} : { principalId }),
      });
      toast.success(`${name.trim()} created`);
      onCreated();
      close(false);
    } catch (err) {
      const message = getUserFriendlyErrorMessage(err, { action: 'create' });
      setError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={onSubmit} className="space-y-5">
          <DialogHeader>
            <DialogTitle>Create a workspace</DialogTitle>
            <DialogDescription>
              Use this when an institution is onboarded outside the request queue. It starts active straight away.
            </DialogDescription>
          </DialogHeader>

          <FieldGroup className="gap-4">
            <Field>
              <FieldLabel htmlFor="workspace-name">Institution name</FieldLabel>
              <Input
                id="workspace-name"
                required
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Greenfield Public School"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="workspace-principal">Principal (optional)</FieldLabel>
              <Select value={principalId} onValueChange={setPrincipalId}>
                <SelectTrigger id="workspace-principal" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_PRINCIPAL}>Assign later</SelectItem>
                  {principals.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name} · {p.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldDescription>
                Only existing accounts with the principal role can be assigned here.
              </FieldDescription>
            </Field>
          </FieldGroup>

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => close(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting || name.trim() === ''}>
              {submitting && <Spinner />}
              Create workspace
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
