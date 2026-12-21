'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ClipboardList, MoreHorizontal, Pencil, Plus, RotateCw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { TableEmptyRow, TableFrame, TableLoadingRows } from '@/components/app/data-table';
import { PageHeader } from '@/components/app/page-header';
import { StatStrip } from '@/components/app/stat-strip';
import { ErrorState, PageSkeleton } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { SearchInput, Toolbar } from '@/components/app/toolbar';
import { useSchool } from '@/components/shell/school-shell';
import { AssignmentDialog } from '@/components/school/assignments/assignment-dialog';
import { SubmissionsView } from '@/components/school/assignments/submissions-view';
import type { Assignment, ClassLite } from '@/components/school/assignments/types';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '@/lib/api';
import { getUserFriendlyErrorMessage } from '@/lib/error-handler';
import { formatDate, formatNumber, formatRelative, pluralize } from '@/lib/format';

const ALL = '__all__';

type Review = typeof ALL | 'to_review' | 'overdue' | 'done';

const REVIEW_FILTERS: { value: Review; label: string }[] = [
  { value: ALL, label: 'All assignments' },
  { value: 'to_review', label: 'To review' },
  { value: 'overdue', label: 'Past due' },
  { value: 'done', label: 'Fully reviewed' },
];

export default function AssignmentsPage() {
  return (
    <React.Suspense fallback={<PageSkeleton />}>
      <AssignmentsScreen />
    </React.Suspense>
  );
}

function AssignmentsScreen() {
  const { isPrincipal } = useSchool();
  // Only teachers can create assignments: the backend blocks principals even in
  // teaching mode (school.controller.ts, PRINCIPAL_BLOCKED).
  const canCreate = !isPrincipal;

  const params = useSearchParams();
  const openId = params.get('id');

  const [assignments, setAssignments] = React.useState<Assignment[]>([]);
  const [classes, setClasses] = React.useState<ClassLite[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);
  const [search, setSearch] = React.useState('');
  const [classFilter, setClassFilter] = React.useState(ALL);
  const [review, setReview] = React.useState<Review>(ALL);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Assignment | null>(null);
  const [toDelete, setToDelete] = React.useState<Assignment | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [assignmentData, classData] = await Promise.all([
        api.get<Assignment[]>('/api/assignments'),
        api.get<{ id: string; name: string }[]>('/api/classes').catch(() => []),
      ]);
      setAssignments(Array.isArray(assignmentData) ? assignmentData : []);
      setClasses((Array.isArray(classData) ? classData : []).map((c) => ({ id: c.id, name: c.name })));
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const now = Date.now();

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return assignments.filter((a) => {
      if (q && !`${a.title} ${a.subject ?? ''}`.toLowerCase().includes(q)) return false;
      if (classFilter !== ALL && a.classId !== classFilter) return false;
      const overdue = new Date(a.dueDate).getTime() < now;
      switch (review) {
        case 'to_review':
          return a.pendingReviewCount > 0;
        case 'overdue':
          return overdue;
        case 'done':
          return a.submissionCount > 0 && a.pendingReviewCount === 0;
        default:
          return true;
      }
    });
  }, [assignments, search, classFilter, review, now]);

  const totals = React.useMemo(
    () => ({
      submissions: assignments.reduce((sum, a) => sum + a.submissionCount, 0),
      pending: assignments.reduce((sum, a) => sum + a.pendingReviewCount, 0),
      overdue: assignments.filter((a) => new Date(a.dueDate).getTime() < now).length,
    }),
    [assignments, now]
  );

  async function deleteAssignment(a: Assignment) {
    try {
      await api.delete(`/api/assignments/${a.id}`);
      setAssignments((prev) => prev.filter((x) => x.id !== a.id));
      toast.success(`“${a.title}” deleted`);
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: 'delete' }));
      throw err;
    }
  }

  if (openId) {
    return (
      <SubmissionsView
        assignmentId={openId}
        initialAssignment={assignments.find((a) => a.id === openId) ?? null}
        canManage
        onChanged={() => void load()}
      />
    );
  }

  const columns = 6;
  const noClasses = classes.length === 0;

  return (
    <>
      <PageHeader
        title="Assignments"
        description={
          loading
            ? 'Work you have set, and what students have handed in.'
            : `${pluralize(assignments.length, 'assignment')} · ${pluralize(totals.pending, 'submission')} waiting to be reviewed.`
        }
        actions={
          canCreate ? (
            <Button onClick={() => setCreateOpen(true)} disabled={noClasses}>
              <Plus />
              New assignment
            </Button>
          ) : null
        }
      />

      {!loading && !error && assignments.length > 0 && (
        <div className="mb-6">
          <StatStrip
            stats={[
              { label: 'Assignments', value: formatNumber(assignments.length) },
              { label: 'Submissions', value: formatNumber(totals.submissions) },
              {
                label: 'To review',
                value: formatNumber(totals.pending),
                hint: totals.pending > 0 ? 'Students are waiting' : 'All caught up',
              },
              { label: 'Past due', value: formatNumber(totals.overdue) },
            ]}
          />
        </div>
      )}

      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search by title or subject" />
        <Select value={classFilter} onValueChange={setClassFilter}>
          <SelectTrigger className="w-40" aria-label="Filter by class">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All classes</SelectItem>
            {classes.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={review} onValueChange={(v) => setReview(v as Review)}>
          <SelectTrigger className="w-40" aria-label="Filter by review state">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {REVIEW_FILTERS.map((f) => (
              <SelectItem key={f.value} value={f.value}>
                {f.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="ghost" size="icon" onClick={() => void load()} aria-label="Refresh" className="ml-auto">
          <RotateCw className={loading ? 'animate-spin' : undefined} />
        </Button>
      </Toolbar>

      {error && !loading ? (
        <TableFrame>
          <ErrorState error={error} onRetry={() => void load()} />
        </TableFrame>
      ) : (
        <TableFrame>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">Assignment</TableHead>
                <TableHead className="hidden md:table-cell">Class</TableHead>
                <TableHead>Due</TableHead>
                <TableHead>Submissions</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-12 pr-4" aria-label="Actions" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableLoadingRows columns={columns} />
              ) : filtered.length === 0 ? (
                assignments.length === 0 ? (
                  <TableEmptyRow
                    columns={columns}
                    title="No assignments yet"
                    description={
                      canCreate
                        ? noClasses
                          ? 'You are not assigned to a class yet. Ask the principal to add you to one, then set work for it here.'
                          : 'Set work for a class, add a rubric, and grade what comes back in one place.'
                        : 'Teachers set assignments for their classes. They appear here as soon as they do.'
                    }
                    action={
                      canCreate && !noClasses ? (
                        <Button variant="outline" onClick={() => setCreateOpen(true)}>
                          <ClipboardList />
                          New assignment
                        </Button>
                      ) : undefined
                    }
                  />
                ) : (
                  <TableEmptyRow
                    columns={columns}
                    title="No assignments match"
                    description="Try another title, or clear the filters."
                    action={
                      <Button
                        variant="ghost"
                        onClick={() => {
                          setSearch('');
                          setClassFilter(ALL);
                          setReview(ALL);
                        }}
                      >
                        Clear filters
                      </Button>
                    }
                  />
                )
              ) : (
                filtered.map((a) => {
                  const overdue = new Date(a.dueDate).getTime() < now;
                  return (
                    <TableRow key={a.id}>
                      <TableCell className="max-w-[13rem] pl-4 md:max-w-sm">
                        <Link
                          href={`/assignments?id=${encodeURIComponent(a.id)}`}
                          className="block min-w-0 outline-none hover:underline focus-visible:underline"
                        >
                          <p className="truncate font-medium">{a.title}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {a.subject || 'No subject'}
                            <span className="md:hidden"> · {a.Class?.name}</span>
                          </p>
                        </Link>
                      </TableCell>
                      <TableCell className="hidden md:table-cell">{a.Class?.name ?? '—'}</TableCell>
                      <TableCell>
                        <p className="whitespace-nowrap">{formatDate(a.dueDate)}</p>
                        <p className="text-xs text-muted-foreground" suppressHydrationWarning>{formatRelative(a.dueDate)}</p>
                      </TableCell>
                      <TableCell className="tabular">
                        {a.submissionCount === 0 ? (
                          <span className="text-muted-foreground">None yet</span>
                        ) : (
                          <>
                            <p>{formatNumber(a.submissionCount)}</p>
                            <p className="text-xs text-muted-foreground">
                              {formatNumber(a.reviewedCount)} reviewed
                            </p>
                          </>
                        )}
                      </TableCell>
                      <TableCell>
                        {a.pendingReviewCount > 0 ? (
                          <StatusBadge tone="warning">{formatNumber(a.pendingReviewCount)} to review</StatusBadge>
                        ) : a.submissionCount > 0 ? (
                          <StatusBadge tone="success">Reviewed</StatusBadge>
                        ) : overdue ? (
                          <StatusBadge tone="danger">Closed, nothing in</StatusBadge>
                        ) : (
                          <StatusBadge tone="info">Open</StatusBadge>
                        )}
                      </TableCell>
                      <TableCell className="pr-4 text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${a.title}`}>
                              <MoreHorizontal />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem asChild>
                              <Link href={`/assignments?id=${encodeURIComponent(a.id)}`}>
                                <ClipboardList />
                                Open submissions
                              </Link>
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => setEditing(a)}>
                              <Pencil />
                              Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem variant="destructive" onSelect={() => setToDelete(a)}>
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

      <AssignmentDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        classes={classes}
        onSaved={() => void load()}
      />

      <AssignmentDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        classes={classes}
        assignment={editing}
        onSaved={(saved) =>
          saved
            ? setAssignments((prev) => prev.map((a) => (a.id === saved.id ? { ...a, ...saved } : a)))
            : void load()
        }
      />

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={`Delete “${toDelete?.title}”?`}
        description="Every submission, grade and rubric score for this assignment is deleted with it. This cannot be undone."
        confirmLabel="Delete assignment"
        destructive
        onConfirm={async () => {
          if (toDelete) await deleteAssignment(toDelete);
        }}
      />
    </>
  );
}
