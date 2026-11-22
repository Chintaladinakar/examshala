'use client';

import * as React from 'react';
import { Check, ExternalLink, RotateCw, X } from 'lucide-react';
import { toast } from 'sonner';
import { RelativeTime } from '@/components/app/relative-time';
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
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Spinner } from '@/components/ui/spinner';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { getUserFriendlyErrorMessage } from '@/lib/error-handler';
import { pluralize } from '@/lib/format';

type WorkspaceRequest = {
  id: string;
  name: string;
  status: string;
  createdAt: string;
  requesterId: string | null;
  requesterName: string | null;
  requesterEmail: string | null;
  requesterExists: boolean;
  institutionType: string | null;
  description: string | null;
  contactName: string | null;
  phone: string | null;
  altPhone: string | null;
  email: string | null;
  studentsCount: string | null;
  teachersCount: string | null;
  academicType: string | null;
  country: string | null;
  state: string | null;
  city: string | null;
  address: string | null;
  website: string | null;
  socialLinks: Record<string, string>;
  rejectionReason: string | null;
};

type ApprovalResult = {
  name: string;
  code: string;
  principal: { id: string; name: string; email: string } | null;
};

const ALL = '__all__';
const COLUMNS = 6;

const REJECTION_REASONS = [
  'Incomplete information: the institution details could not be verified.',
  'Invalid contact details: the phone number or email address is unreachable.',
  'Duplicate institution: this institution is already registered on EDUsphere.',
  'Out of scope: this does not look like a teaching institution.',
];
const OTHER_REASON = '__other__';

function orNotProvided(value: string | null) {
  return value ?? <span className="text-muted-foreground">Not provided</span>;
}

export default function AdminWorkspaceRequestsPage() {
  const [requests, setRequests] = React.useState<WorkspaceRequest[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('PENDING');
  const [typeFilter, setTypeFilter] = React.useState(ALL);

  const [selected, setSelected] = React.useState<WorkspaceRequest | null>(null);
  const [rejecting, setRejecting] = React.useState<WorkspaceRequest | null>(null);
  const [approving, setApproving] = React.useState(false);
  const [result, setResult] = React.useState<ApprovalResult | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<WorkspaceRequest[]>('/api/admin/workspace-requests');
      setRequests(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const types = React.useMemo(
    () => Array.from(new Set(requests.map((r) => r.institutionType).filter((t): t is string => Boolean(t)))).sort(),
    [requests]
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((r) => {
      const matchesText =
        !q || `${r.name} ${r.contactName ?? ''} ${r.email ?? ''} ${r.city ?? ''}`.toLowerCase().includes(q);
      const matchesStatus = statusFilter === ALL || (r.status || '').toUpperCase() === statusFilter;
      const matchesType = typeFilter === ALL || r.institutionType === typeFilter;
      return matchesText && matchesStatus && matchesType;
    });
  }, [requests, search, statusFilter, typeFilter]);

  const pendingCount = requests.filter((r) => (r.status || '').toUpperCase() === 'PENDING').length;

  async function approve(request: WorkspaceRequest) {
    setApproving(true);
    try {
      const res = await api.patch<ApprovalResult & { code: string }>('/api/admin/workspace-requests', {
        workspaceId: request.id,
        action: 'approve',
      });
      setSelected(null);
      setResult({ name: request.name, code: res.code, principal: res.principal ?? null });
      toast.success(`${request.name} approved`);
      await load();
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: 'update' }));
    } finally {
      setApproving(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Workspace requests"
        description={
          // Not just `loading`: on a failed load the list is empty, and a count
          // derived from it would state a figure the server never returned.
          loading || error
            ? 'Institutions asking to join EDUsphere.'
            : pendingCount > 0
              ? `${pluralize(pendingCount, 'request')} waiting for a decision.`
              : 'Nothing is waiting for a decision.'
        }
        actions={
          <Button variant="outline" onClick={() => void load()}>
            <RotateCw />
            Refresh
          </Button>
        }
      />

      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search by institution, contact or city" />
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-36" size="sm" aria-label="Filter by status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="PENDING">Pending</SelectItem>
            <SelectItem value="REJECTED">Rejected</SelectItem>
            <SelectItem value={ALL}>All</SelectItem>
          </SelectContent>
        </Select>
        {types.length > 1 && (
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="w-44" size="sm" aria-label="Filter by institution type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All types</SelectItem>
              {types.map((t) => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </Toolbar>

      {error && !loading ? (
        <TableFrame>
          <ErrorState error={error} title="Requests didn’t load" onRetry={() => void load()} />
        </TableFrame>
      ) : (
        <TableFrame>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">Institution</TableHead>
                <TableHead className="hidden md:table-cell">Type</TableHead>
                <TableHead>Applicant</TableHead>
                <TableHead className="hidden lg:table-cell">Size</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-24 pr-4" aria-label="Actions" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableLoadingRows columns={COLUMNS} />
              ) : filtered.length === 0 ? (
                requests.length === 0 ? (
                  <TableEmptyRow
                    columns={COLUMNS}
                    title="No requests yet"
                    description="When an institution applies for a workspace from the sign-up flow, it lands here for approval."
                  />
                ) : (
                  <TableEmptyRow
                    columns={COLUMNS}
                    title={statusFilter === 'PENDING' ? 'Nothing waiting' : 'No requests match'}
                    description={
                      statusFilter === 'PENDING'
                        ? 'Every request has been decided. Switch the filter to see rejected ones.'
                        : 'Try a different search, or clear the filters.'
                    }
                    action={
                      <Button
                        variant="ghost"
                        onClick={() => {
                          setSearch('');
                          setStatusFilter(ALL);
                          setTypeFilter(ALL);
                        }}
                      >
                        Clear filters
                      </Button>
                    }
                  />
                )
              ) : (
                filtered.map((r) => (
                  <TableRow key={r.id}>
                    {/* See the note in admin/users: a max-width is what lets `truncate`
                        hold the column at a sane size in an auto-layout table. */}
                    <TableCell className="max-w-[22rem] pl-4">
                      <button
                        type="button"
                        onClick={() => setSelected(r)}
                        className="block w-full min-w-0 text-left outline-none focus-visible:underline"
                      >
                        <span className="block truncate font-medium hover:underline">{r.name}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {r.city ?? 'Location not provided'}
                        </span>
                      </button>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      {r.institutionType ?? <span className="text-muted-foreground">—</span>}
                    </TableCell>
                    <TableCell className="max-w-[16rem]">
                      <div className="min-w-0">
                        <p className="truncate">{r.contactName ?? r.requesterName ?? 'Not provided'}</p>
                        <p className="truncate text-xs text-muted-foreground">{r.email ?? r.requesterEmail ?? '—'}</p>
                      </div>
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground lg:table-cell">
                      {r.studentsCount || r.teachersCount
                        ? `${r.studentsCount ?? '—'} students · ${r.teachersCount ?? '—'} teachers`
                        : '—'}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={(r.status || 'pending').toLowerCase()} />
                    </TableCell>
                    <TableCell className="pr-4 text-right">
                      <Button variant="ghost" size="sm" onClick={() => setSelected(r)}>
                        Review
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableFrame>
      )}

      {/* Review ---------------------------------------------------------- */}
      <Sheet open={selected !== null} onOpenChange={(open) => !open && !approving && setSelected(null)}>
        <SheetContent className="w-full gap-0 sm:max-w-lg">
          {selected && (
            <>
              <SheetHeader className="border-b p-4 md:p-5">
                <SheetTitle>{selected.name}</SheetTitle>
                <SheetDescription>
                  Applied <RelativeTime value={selected.createdAt} />
                  {selected.institutionType ? ` · ${selected.institutionType}` : ''}
                </SheetDescription>
              </SheetHeader>

              <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4 md:p-5">
                {selected.description && <p className="text-sm">{selected.description}</p>}

                <div className="space-y-3">
                  <h3 className="text-sm font-medium">Applicant</h3>
                  <DetailList
                    items={[
                      { label: 'Contact', value: orNotProvided(selected.contactName ?? selected.requesterName) },
                      { label: 'Email', value: orNotProvided(selected.email ?? selected.requesterEmail) },
                      { label: 'Phone', value: orNotProvided(selected.phone) },
                      ...(selected.altPhone ? [{ label: 'Other phone', value: selected.altPhone }] : []),
                      {
                        label: 'Account',
                        value: selected.requesterExists ? (
                          <span className="font-mono text-xs">{selected.requesterId}</span>
                        ) : (
                          <span className="text-destructive">No longer exists</span>
                        ),
                      },
                    ]}
                  />
                </div>

                <div className="space-y-3">
                  <h3 className="text-sm font-medium">Institution</h3>
                  <DetailList
                    items={[
                      { label: 'Type', value: orNotProvided(selected.institutionType) },
                      { label: 'Teaching', value: orNotProvided(selected.academicType) },
                      { label: 'Students', value: orNotProvided(selected.studentsCount) },
                      { label: 'Teachers', value: orNotProvided(selected.teachersCount) },
                      {
                        label: 'Address',
                        value: orNotProvided(
                          [selected.address, selected.city, selected.state, selected.country]
                            .filter(Boolean)
                            .join(', ') || null
                        ),
                      },
                      {
                        label: 'Website',
                        value: selected.website ? (
                          <a
                            href={selected.website.startsWith('http') ? selected.website : `https://${selected.website}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 underline underline-offset-4"
                          >
                            {selected.website}
                            <ExternalLink className="size-3" />
                          </a>
                        ) : (
                          <span className="text-muted-foreground">Not provided</span>
                        ),
                      },
                    ]}
                  />
                </div>

                {(selected.status || '').toUpperCase() === 'REJECTED' ? (
                  <div className="space-y-1.5">
                    <h3 className="text-sm font-medium">Rejected</h3>
                    <p className="text-sm text-muted-foreground">
                      {selected.rejectionReason ?? 'No reason was recorded.'}
                    </p>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Approving creates the workspace, makes the applicant its principal and sends them a join code to
                    share with teachers and students.
                  </p>
                )}
              </div>

              {(selected.status || '').toUpperCase() === 'PENDING' && (
                <SheetFooter className="flex-row justify-end border-t p-4 md:p-5">
                  <Button type="button" variant="outline" onClick={() => setRejecting(selected)} disabled={approving}>
                    <X />
                    Reject
                  </Button>
                  <Button
                    type="button"
                    onClick={() => void approve(selected)}
                    disabled={approving || !selected.requesterExists}
                  >
                    {approving ? <Spinner /> : <Check />}
                    Approve request
                  </Button>
                </SheetFooter>
              )}
            </>
          )}
        </SheetContent>
      </Sheet>

      <RejectDialog
        request={rejecting}
        onClose={() => setRejecting(null)}
        onRejected={() => {
          setRejecting(null);
          setSelected(null);
          void load();
        }}
      />

      {/* Approval result -------------------------------------------------- */}
      <Dialog open={result !== null} onOpenChange={(open) => !open && setResult(null)}>
        <DialogContent className="sm:max-w-md">
          {result && (
            <>
              <DialogHeader>
                <div className="mb-2 flex size-10 items-center justify-center rounded-lg border">
                  <Check className="size-5" />
                </div>
                <DialogTitle>{result.name} is live</DialogTitle>
                <DialogDescription>
                  {/* The server writes an in-app notification; it does not send mail,
                      so the copy must not promise an email. */}
                  {result.principal
                    ? `${result.principal.name} (${result.principal.email}) is now its principal, and a notification is waiting for them in EDUsphere.`
                    : 'The applicant is now its principal, and a notification is waiting for them in EDUsphere.'}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3">
                <dl className="divide-y rounded-lg border bg-muted/30 text-sm">
                  <div className="flex items-center justify-between gap-4 px-3 py-2.5">
                    <dt className="text-muted-foreground">Join code</dt>
                    <dd className="flex items-center gap-1">
                      <span className="font-mono font-medium select-all">{result.code}</span>
                      <CopyButton value={result.code} size="icon-sm" aria-label="Copy join code" />
                    </dd>
                  </div>
                </dl>
                <p className="text-xs text-muted-foreground">
                  Teachers and students use this code to ask to join. The principal can see it in their workspace
                  settings, so you do not have to pass it on.
                </p>
              </div>
              <DialogFooter>
                <Button type="button" onClick={() => setResult(null)}>
                  Done
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Reject                                                                      */
/* -------------------------------------------------------------------------- */

function RejectDialog({
  request,
  onClose,
  onRejected,
}: {
  request: WorkspaceRequest | null;
  onClose: () => void;
  onRejected: () => void;
}) {
  const [choice, setChoice] = React.useState(REJECTION_REASONS[0]!);
  const [custom, setCustom] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (request) {
      setChoice(REJECTION_REASONS[0]!);
      setCustom('');
    }
  }, [request]);

  const reason = choice === OTHER_REASON ? custom.trim() : choice;

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!request || reason === '') return;
    setSubmitting(true);
    try {
      await api.patch('/api/admin/workspace-requests', {
        workspaceId: request.id,
        action: 'reject',
        rejectionReason: reason,
      });
      toast.success(`${request.name} rejected`, {
        description: 'The applicant will see your reason in their notifications.',
      });
      onRejected();
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: 'update' }));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={request !== null} onOpenChange={(open) => !open && !submitting && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={onSubmit} className="space-y-5">
          <DialogHeader>
            <DialogTitle>Reject {request?.name}?</DialogTitle>
            <DialogDescription>
              The applicant is told why, and can apply again once it is sorted. Nothing is deleted.
            </DialogDescription>
          </DialogHeader>

          <FieldGroup className="gap-4">
            <Field>
              <FieldLabel htmlFor="reject-reason">Reason</FieldLabel>
              <Select value={choice} onValueChange={setChoice}>
                <SelectTrigger id="reject-reason" className="h-auto w-full text-left">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {REJECTION_REASONS.map((r) => (
                    <SelectItem key={r} value={r}>
                      {r}
                    </SelectItem>
                  ))}
                  <SelectItem value={OTHER_REASON}>Something else</SelectItem>
                </SelectContent>
              </Select>
              <FieldDescription>The applicant sees this exact text.</FieldDescription>
            </Field>
            {choice === OTHER_REASON && (
              <Field>
                <FieldLabel htmlFor="reject-custom">Your reason</FieldLabel>
                <Textarea
                  id="reject-custom"
                  required
                  rows={3}
                  value={custom}
                  onChange={(e) => setCustom(e.target.value)}
                  placeholder="Tell them what was wrong and what to do next."
                />
              </Field>
            )}
          </FieldGroup>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive" disabled={submitting || reason === ''}>
              {submitting && <Spinner />}
              Reject request
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
