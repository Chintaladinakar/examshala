'use client';

import * as React from 'react';
import { ListChecks, RotateCw, ShieldAlert } from 'lucide-react';
import { TableEmptyRow, TableFrame, TableLoadingRows } from '@/components/app/data-table';
import { Meter } from '@/components/app/meter';
import { PageHeader } from '@/components/app/page-header';
import { DetailList, Panel } from '@/components/app/panel';
import { StatStrip } from '@/components/app/stat-strip';
import { ErrorState } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { SearchInput, Toolbar } from '@/components/app/toolbar';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '@/lib/api';
import { initialsFor } from '@/lib/client-auth';
import { formatDate, formatDateTime, formatNumber, formatRelative, formatScore, pluralize } from '@/lib/format';
import { GradeSheet } from './grade-sheet';
import { RubricDialog } from './rubric-dialog';
import {
  PLAGIARISM_LABELS,
  asRubric,
  isLate,
  type Assignment,
  type Rubric,
  type Submission,
  type SubmissionRow,
} from './types';

const ALL = '__all__';

type Filter = typeof ALL | 'to_review' | 'reviewed' | 'missing' | 'late' | 'flagged';

const FILTERS: { value: Filter; label: string }[] = [
  { value: ALL, label: 'Everyone' },
  { value: 'to_review', label: 'To review' },
  { value: 'reviewed', label: 'Reviewed' },
  { value: 'missing', label: 'Not submitted' },
  { value: 'late', label: 'Late' },
  { value: 'flagged', label: 'Flagged' },
];

/**
 * The grading roster for one assignment: every student in the class, what they
 * handed in, and the mark. Loads `/api/assignments/:id/submissions` and the
 * rubric for the assignment.
 */
export function SubmissionsView({
  assignmentId,
  initialAssignment,
  canManage,
  onChanged,
}: {
  assignmentId: string;
  /** Row from the list, so the header renders before the roster arrives. */
  initialAssignment?: Assignment | null;
  canManage: boolean;
  /** Called after a change that alters the list counts. */
  onChanged: () => void;
}) {
  const [assignment, setAssignment] = React.useState<Assignment | null>(initialAssignment ?? null);
  const [rows, setRows] = React.useState<SubmissionRow[]>([]);
  const [rubric, setRubric] = React.useState<Rubric | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);
  const [search, setSearch] = React.useState('');
  const [filter, setFilter] = React.useState<Filter>(ALL);
  const [grading, setGrading] = React.useState<SubmissionRow | null>(null);
  const [rubricOpen, setRubricOpen] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // The roster endpoint returns the assignment without its class, so the
      // class list fills in the name when the page is opened by its link.
      const [roster, rubricData, classes] = await Promise.all([
        api.get<{ assignment: Assignment; submissions: SubmissionRow[] }>(
          `/api/assignments/${assignmentId}/submissions`
        ),
        api.get<unknown>(`/api/assignments/${assignmentId}/rubric`).catch(() => null),
        api.get<{ id: string; name: string }[]>('/api/classes').catch(() => []),
      ]);
      const klass =
        (Array.isArray(classes) ? classes : []).find((c) => c.id === roster.assignment?.classId) ?? null;
      setAssignment((prev) => ({
        ...(prev ?? ({} as Assignment)),
        ...roster.assignment,
        Class: prev?.Class ?? (klass ? { id: klass.id, name: klass.name } : null),
      }));
      setRows(Array.isArray(roster.submissions) ? roster.submissions : []);
      setRubric(asRubric(rubricData));
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [assignmentId]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const dueDate = assignment?.dueDate;

  const stats = React.useMemo(() => {
    const submitted = rows.filter((r) => r.submission);
    return {
      roster: rows.length,
      submitted: submitted.length,
      reviewed: submitted.filter((r) => r.submission!.status === 'reviewed').length,
      late: submitted.filter((r) => isLate(r.submission!, dueDate)).length,
      flagged: submitted.filter((r) => r.submission!.plagiarismStatus === 'flagged').length,
    };
  }, [rows, dueDate]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (q && !`${r.name} ${r.email}`.toLowerCase().includes(q)) return false;
      const s = r.submission;
      switch (filter) {
        case 'to_review':
          return Boolean(s) && s!.status !== 'reviewed';
        case 'reviewed':
          return s?.status === 'reviewed';
        case 'missing':
          return !s;
        case 'late':
          return Boolean(s) && isLate(s!, dueDate);
        case 'flagged':
          return s?.plagiarismStatus === 'flagged';
        default:
          return true;
      }
    });
  }, [rows, search, filter, dueDate]);

  function applyUpdate(studentId: string, submission: Submission) {
    setRows((prev) => prev.map((r) => (r.studentId === studentId ? { ...r, submission } : r)));
    setGrading((prev) => (prev && prev.studentId === studentId ? { ...prev, submission } : prev));
    onChanged();
  }

  const columns = 6;

  return (
    <>
      <PageHeader
        back={{ href: '/assignments', label: 'Assignments' }}
        title={assignment?.title ?? 'Submissions'}
        description={
          assignment
            ? [assignment.Class?.name, `due ${formatDateTime(assignment.dueDate)}`].filter(Boolean).join(' · ')
            : 'Loading the grading roster.'
        }
        actions={
          canManage && assignment ? (
            <Button variant="outline" onClick={() => setRubricOpen(true)}>
              <ListChecks />
              {rubric ? 'Edit rubric' : 'Add rubric'}
            </Button>
          ) : null
        }
      />

      {error && !loading ? (
        <Panel>
          <ErrorState error={error} onRetry={() => void load()} />
        </Panel>
      ) : (
        <div className="space-y-6">
          <Panel title="Instructions">
            {loading && !assignment ? (
              <div className="space-y-2">
                <Skeleton className="h-3.5 w-full" />
                <Skeleton className="h-3.5 w-2/3" />
              </div>
            ) : (
              <>
                <p className="text-sm whitespace-pre-wrap">{assignment?.description}</p>
                <DetailList
                  className="mt-4 border-t pt-4"
                  items={[
                    { label: 'Due', value: formatDateTime(assignment?.dueDate) },
                    { label: 'Marked out of', value: assignment?.marks != null ? formatNumber(assignment.marks) : 'Not marked' },
                    { label: 'Subject', value: assignment?.subject || 'Not set' },
                    {
                      label: 'Rubric',
                      value: rubric
                        ? `${rubric.title} · ${pluralize(rubric.criteria.length, 'criterion', 'criteria')} · ${formatNumber(
                            rubric.criteria.reduce((sum, c) => sum + c.maxPoints, 0)
                          )} points`
                        : 'None yet',
                    },
                    ...(assignment?.attachments?.length
                      ? [{ label: 'Attachments', value: assignment.attachments.join(', ') }]
                      : []),
                  ]}
                />
              </>
            )}
          </Panel>

          {assignment?.feedbacks && assignment.feedbacks.length > 0 && (
            <Panel title="Notes from the principal" flush>
              <ul className="divide-y">
                {assignment.feedbacks.map((f) => (
                  <li key={f.id} className="px-4 py-3 md:px-5">
                    <p className="text-sm">{f.comment}</p>
                    <p className="mt-1 text-xs text-muted-foreground" suppressHydrationWarning>
                      {f.Creator?.name ?? 'Principal'} · {formatRelative(f.createdAt)}
                    </p>
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          <StatStrip
            stats={[
              {
                label: 'Submitted',
                value: `${formatNumber(stats.submitted)} / ${formatNumber(stats.roster)}`,
                hint: stats.roster ? `${formatNumber(stats.roster - stats.submitted)} still to hand in` : undefined,
              },
              {
                label: 'Reviewed',
                value: formatNumber(stats.reviewed),
                hint: `${formatNumber(Math.max(0, stats.submitted - stats.reviewed))} waiting`,
              },
              { label: 'Late', value: formatNumber(stats.late) },
              { label: 'Flagged', value: formatNumber(stats.flagged), trend: stats.flagged > 0 ? 'down' : undefined },
            ]}
          />

          <div>
            <Toolbar>
              <SearchInput value={search} onChange={setSearch} placeholder="Search students" />
              <Select value={filter} onValueChange={(v) => setFilter(v as Filter)}>
                <SelectTrigger className="w-40" aria-label="Filter submissions">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FILTERS.map((f) => (
                    <SelectItem key={f.value} value={f.value}>
                      {f.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => void load()}
                aria-label="Refresh"
                className="ml-auto"
              >
                <RotateCw className={loading ? 'animate-spin' : undefined} />
              </Button>
            </Toolbar>

            <TableFrame>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="pl-4">Student</TableHead>
                    <TableHead>Submitted</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="hidden md:table-cell">Plagiarism</TableHead>
                    <TableHead>Mark</TableHead>
                    <TableHead className="w-24 pr-4" aria-label="Actions" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableLoadingRows columns={columns} />
                  ) : filtered.length === 0 ? (
                    rows.length === 0 ? (
                      <TableEmptyRow
                        columns={columns}
                        title="No students in this class"
                        description="Add students to the class and they will appear here as soon as they hand something in."
                      />
                    ) : (
                      <TableEmptyRow
                        columns={columns}
                        title="No students match"
                        description="Try another name, or show everyone."
                        action={
                          <Button
                            variant="ghost"
                            onClick={() => {
                              setSearch('');
                              setFilter(ALL);
                            }}
                          >
                            Clear filters
                          </Button>
                        }
                      />
                    )
                  ) : (
                    filtered.map((r) => {
                      const s = r.submission;
                      const late = s ? isLate(s, dueDate) : false;
                      return (
                        <TableRow key={r.studentId}>
                          <TableCell className="pl-4">
                            <div className="flex items-center gap-3">
                              <Avatar className="size-7 rounded-md">
                                <AvatarFallback className="rounded-md text-[11px]">
                                  {initialsFor(r.name)}
                                </AvatarFallback>
                              </Avatar>
                              <div className="min-w-0">
                                <p className="truncate font-medium">{r.name}</p>
                                <p className="truncate text-xs text-muted-foreground">{r.email}</p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            {s ? (
                              <div className="min-w-0">
                                <p className="whitespace-nowrap">{formatDate(s.submittedAt)}</p>
                                <p className="text-xs text-muted-foreground" suppressHydrationWarning>{formatRelative(s.submittedAt)}</p>
                              </div>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {s ? (
                                <StatusBadge status={s.status} />
                              ) : r.isMissing ? (
                                <StatusBadge tone="danger">Missing</StatusBadge>
                              ) : (
                                <StatusBadge tone="neutral">Not submitted</StatusBadge>
                              )}
                              {late && s?.status !== 'late' && <StatusBadge tone="warning">Late</StatusBadge>}
                            </div>
                          </TableCell>
                          <TableCell className="hidden md:table-cell">
                            {s ? (
                              <span
                                className={
                                  s.plagiarismStatus === 'flagged'
                                    ? 'inline-flex items-center gap-1.5 text-destructive'
                                    : 'text-muted-foreground'
                                }
                              >
                                {s.plagiarismStatus === 'flagged' && <ShieldAlert className="size-3.5" />}
                                {PLAGIARISM_LABELS[s.plagiarismStatus ?? 'not_checked'] ?? 'Not checked'}
                                {s.plagiarismScore != null ? ` · ${s.plagiarismScore}%` : ''}
                              </span>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell>
                            {s && s.marksObtained != null ? (
                              <div className="w-20 space-y-1.5">
                                <span className="text-sm tabular">
                                  {formatScore(s.marksObtained, assignment?.marks ?? null)}
                                </span>
                                {assignment?.marks ? (
                                  <Meter
                                    value={s.marksObtained}
                                    max={assignment.marks}
                                    label={`${r.name} scored ${s.marksObtained} of ${assignment.marks}`}
                                  />
                                ) : null}
                              </div>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell className="pr-4 text-right">
                            <Button
                              variant={s && s.status !== 'reviewed' ? 'outline' : 'ghost'}
                              size="sm"
                              onClick={() => setGrading(r)}
                            >
                              {s ? (s.status === 'reviewed' ? 'Review' : 'Grade') : 'Open'}
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </TableFrame>
          </div>
        </div>
      )}

      {assignment && (
        <GradeSheet
          row={grading}
          assignment={assignment}
          rubric={rubric}
          onOpenChange={(open) => !open && setGrading(null)}
          onUpdated={applyUpdate}
        />
      )}

      {assignment && (
        <RubricDialog
          open={rubricOpen}
          onOpenChange={setRubricOpen}
          assignmentId={assignmentId}
          assignmentMarks={assignment.marks}
          rubric={rubric}
          onSaved={(saved) => setRubric(asRubric(saved))}
        />
      )}
    </>
  );
}
