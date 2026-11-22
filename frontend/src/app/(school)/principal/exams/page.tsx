'use client';

import * as React from 'react';
import { Ban, Check, ClipboardCheck, MoreHorizontal, RotateCcw, RotateCw, Send, Square, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ExamDetailView, type ExamAction } from '@/components/school/exams/exam-detail-view';
import {
  PHASES,
  examActions,
  examPhase,
  examTypeLabel,
  phaseLabel,
  scheduleLabel,
  type ClassLite,
  type Exam,
} from '@/components/school/exams/exam-model';
import { ReviewDialog, type ReviewAction } from '@/components/school/exams/review-dialog';
import { ScheduleDialog } from '@/components/school/exams/schedule-dialog';
import { PrincipalOnly } from '@/components/school/people/people-shared';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { TableEmptyRow, TableFrame, TableLoadingRows } from '@/components/app/data-table';
import { PageHeader } from '@/components/app/page-header';
import { Panel } from '@/components/app/panel';
import { StatStrip } from '@/components/app/stat-strip';
import { ErrorState, StatSkeleton } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { SearchInput, Toolbar } from '@/components/app/toolbar';
import { useSchool } from '@/components/shell/school-shell';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '@/lib/api';
import { serverErrorMessage } from '@/lib/error-handler';
import { formatDuration, formatNumber, formatRelative, pluralize } from '@/lib/format';

const ALL = '__all__';

/**
 * The principal's view of every exam in the institution. Approval comes first:
 * a teacher's exam cannot be published until it is approved, so the queue at
 * the top is the thing that blocks other people's work.
 */
export default function PrincipalExamsPage() {
  const { principalMode } = useSchool();

  const [exams, setExams] = React.useState<Exam[]>([]);
  const [classes, setClasses] = React.useState<ClassLite[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);

  const [search, setSearch] = React.useState('');
  const [phaseFilter, setPhaseFilter] = React.useState(ALL);
  const [classFilter, setClassFilter] = React.useState(ALL);
  const [reviewFilter, setReviewFilter] = React.useState(ALL);

  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [detailVersion, setDetailVersion] = React.useState(0);

  const [schedule, setSchedule] = React.useState<{ exam: Exam; mode: 'publish' | 'reschedule' } | null>(null);
  const [review, setReview] = React.useState<{ exam: Exam; action: ReviewAction } | null>(null);
  const [confirm, setConfirm] = React.useState<{ exam: Exam; kind: 'close' | 'delete' } | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [examData, classData] = await Promise.all([
        api.get<Exam[]>('/api/exams'),
        api.get<{ id: string; name: string }[]>('/api/classes'),
      ]);
      setExams(Array.isArray(examData) ? examData : []);
      setClasses((Array.isArray(classData) ? classData : []).map((c) => ({ id: c.id, name: c.name })));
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

  function applyUpdate(updated: Exam) {
    setExams((prev) => prev.map((e) => (e.id === updated.id ? { ...e, ...updated } : e)));
    setDetailVersion((v) => v + 1);
  }

  async function submitReview(exam: Exam, action: ReviewAction, note: string | undefined) {
    try {
      const updated = await api.patch<Exam>(`/api/exams/${exam.id}/review`, { action, reviewNote: note });
      applyUpdate(updated);
      toast.success(action === 'approve' ? 'Exam approved' : 'Sent back to the teacher');
    } catch (err) {
      toast.error(serverErrorMessage(err, 'update'));
      throw err;
    }
  }

  async function setStatus(exam: Exam, status: 'draft' | 'archived') {
    try {
      const updated = await api.patch<Exam>(`/api/exams/${exam.id}/status`, { status });
      applyUpdate(updated);
      toast.success(status === 'archived' ? 'Exam closed' : 'Exam moved back to draft');
    } catch (err) {
      toast.error(serverErrorMessage(err, 'update'));
      throw err;
    }
  }

  async function remove(exam: Exam) {
    try {
      await api.delete(`/api/exams/${exam.id}`);
      setExams((prev) => prev.filter((e) => e.id !== exam.id));
      if (selectedId === exam.id) setSelectedId(null);
      toast.success('Exam deleted');
    } catch (err) {
      toast.error(serverErrorMessage(err, 'delete'));
      throw err;
    }
  }

  function handleAction(exam: Exam, action: ExamAction) {
    switch (action) {
      case 'publish':
        setSchedule({ exam, mode: 'publish' });
        break;
      case 'reschedule':
        setSchedule({ exam, mode: 'reschedule' });
        break;
      case 'close':
        setConfirm({ exam, kind: 'close' });
        break;
      case 'delete':
        setConfirm({ exam, kind: 'delete' });
        break;
      case 'reopen':
        setStatus(exam, 'draft').catch(() => {});
        break;
      case 'approve':
        setReview({ exam, action: 'approve' });
        break;
      case 'reject':
        setReview({ exam, action: 'reject' });
        break;
    }
  }

  const awaiting = React.useMemo(() => exams.filter((e) => e.reviewStatus === 'pending'), [exams]);

  const counts = React.useMemo(() => {
    const byPhase = { draft: 0, scheduled: 0, live: 0, completed: 0, closed: 0 };
    for (const e of exams) byPhase[examPhase(e)] += 1;
    return byPhase;
  }, [exams]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return exams.filter((e) => {
      const matchText = !q || `${e.title} ${e.subject ?? ''} ${e.Class?.name ?? ''}`.toLowerCase().includes(q);
      const matchPhase = phaseFilter === ALL || examPhase(e) === phaseFilter;
      const matchClass = classFilter === ALL || e.Class?.id === classFilter;
      const matchReview = reviewFilter === ALL || e.reviewStatus === reviewFilter;
      return matchText && matchPhase && matchClass && matchReview;
    });
  }, [exams, search, phaseFilter, classFilter, reviewFilter]);

  const filtersActive =
    search.trim() !== '' || phaseFilter !== ALL || classFilter !== ALL || reviewFilter !== ALL;
  const selected = selectedId ? exams.find((e) => e.id === selectedId) : undefined;
  const columns = 7;

  const dialogs = (
    <>
      {schedule && (
        <ScheduleDialog
          open
          onOpenChange={(open) => !open && setSchedule(null)}
          exam={schedule.exam}
          mode={schedule.mode}
          onDone={applyUpdate}
        />
      )}

      {review && (
        <ReviewDialog
          open
          onOpenChange={(open) => !open && setReview(null)}
          action={review.action}
          subject={review.exam.title}
          onSubmit={(note) => submitReview(review.exam, review.action, note)}
        />
      )}

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={confirm?.kind === 'delete' ? `Delete ${confirm?.exam.title}?` : `Close ${confirm?.exam.title}?`}
        description={
          confirm?.kind === 'delete'
            ? 'The exam and its question list are removed. This cannot be undone.'
            : 'Students can no longer start or continue this exam. Results stay, and it can go back to draft later.'
        }
        confirmLabel={confirm?.kind === 'delete' ? 'Delete' : 'Close exam'}
        destructive={confirm?.kind === 'delete'}
        onConfirm={async () => {
          if (!confirm) return;
          if (confirm.kind === 'delete') await remove(confirm.exam);
          else await setStatus(confirm.exam, 'archived');
        }}
      />
    </>
  );

  if (!principalMode) {
    return <PrincipalOnly title="Exams" what="Approving and overseeing exams" />;
  }

  if (selectedId) {
    return (
      <>
        <ExamDetailView
          examId={selectedId}
          listRow={selected}
          version={detailVersion}
          isPrincipal
          onBack={() => setSelectedId(null)}
          onAction={handleAction}
          onEdited={applyUpdate}
        />
        {dialogs}
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Exams"
        description={
          loading
            ? 'Every exam in the institution, and the ones waiting for your approval.'
            : `${pluralize(exams.length, 'exam')} across ${pluralize(classes.length, 'class', 'classes')}${
                awaiting.length > 0 ? `, ${awaiting.length} waiting for you` : ''
              }.`
        }
        actions={
          <Button variant="outline" onClick={() => void load()} disabled={loading}>
            <RotateCw className={loading ? 'animate-spin' : undefined} />
            Refresh
          </Button>
        }
      />

      {loading ? (
        <StatSkeleton />
      ) : (
        <StatStrip
          stats={[
            {
              label: 'Awaiting approval',
              value: formatNumber(awaiting.length),
              hint: awaiting.length > 0 ? 'Teachers cannot publish these yet' : undefined,
            },
            { label: 'Live now', value: formatNumber(counts.live) },
            { label: 'Scheduled', value: formatNumber(counts.scheduled) },
            { label: 'Completed', value: formatNumber(counts.completed) },
          ]}
        />
      )}

      <section className="mt-6">
        <Panel
          title="Waiting for approval"
          description="A teacher's exam stays unpublishable until you approve it."
          flush
        >
          {loading ? (
            <div className="space-y-3 p-4 md:p-5">
              {Array.from({ length: 2 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : awaiting.length === 0 ? (
            <p className="flex items-center gap-2 px-4 py-4 text-sm text-muted-foreground md:px-5">
              <ClipboardCheck className="size-4 shrink-0" />
              Nothing is waiting. Exams appear here when a teacher submits one.
            </p>
          ) : (
            <ul className="divide-y">
              {awaiting.map((exam) => (
                <li key={exam.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3.5 md:px-5">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => setSelectedId(exam.id)}
                      className="block max-w-full truncate text-left text-sm font-medium outline-none hover:underline focus-visible:underline"
                    >
                      {exam.title}
                    </button>
                    <p className="text-xs text-muted-foreground">
                      {[
                        exam.Class?.name,
                        examTypeLabel(exam.examType),
                        exam.subject,
                        pluralize(exam._count?.examQuestions ?? 0, 'question'),
                        formatDuration(exam.durationMinutes),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    {exam.reviewNote && <p className="mt-1 text-xs text-muted-foreground">Note: {exam.reviewNote}</p>}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="hidden text-xs text-muted-foreground sm:inline" suppressHydrationWarning>
                      {exam.createdAt ? formatRelative(exam.createdAt) : null}
                    </span>
                    <Button variant="ghost" size="sm" onClick={() => setSelectedId(exam.id)}>
                      Read it
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => handleAction(exam, 'reject')}>
                      <Ban />
                      Send back
                    </Button>
                    <Button size="sm" onClick={() => handleAction(exam, 'approve')}>
                      <Check />
                      Approve
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </section>

      <h2 className="mt-8 mb-3 text-sm font-medium">All exams</h2>

      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search by title, subject or class" />
        <Select value={phaseFilter} onValueChange={setPhaseFilter}>
          <SelectTrigger className="w-36" aria-label="Filter by status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All statuses</SelectItem>
            {PHASES.map((p) => (
              <SelectItem key={p.value} value={p.value}>
                {p.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={classFilter} onValueChange={setClassFilter}>
          <SelectTrigger className="w-36" aria-label="Filter by class">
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
        <Select value={reviewFilter} onValueChange={setReviewFilter}>
          <SelectTrigger className="w-40" aria-label="Filter by approval">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Any approval</SelectItem>
            <SelectItem value="pending">Awaiting approval</SelectItem>
            <SelectItem value="approved">Approved</SelectItem>
            <SelectItem value="rejected">Sent back</SelectItem>
          </SelectContent>
        </Select>
      </Toolbar>

      {error && !loading ? (
        <TableFrame>
          <ErrorState error={error} title="Exams didn’t load" onRetry={() => void load()} />
        </TableFrame>
      ) : (
        <TableFrame>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">Exam</TableHead>
                <TableHead className="hidden md:table-cell">Class</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden lg:table-cell">Schedule</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Questions</TableHead>
                <TableHead className="text-right">Attempts</TableHead>
                <TableHead className="w-12 pr-4" aria-label="Actions" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableLoadingRows columns={columns} />
              ) : filtered.length === 0 ? (
                filtersActive ? (
                  <TableEmptyRow
                    columns={columns}
                    title="No exams match"
                    description="Try a different search, or clear the filters."
                    action={
                      <Button
                        variant="ghost"
                        onClick={() => {
                          setSearch('');
                          setPhaseFilter(ALL);
                          setClassFilter(ALL);
                          setReviewFilter(ALL);
                        }}
                      >
                        Clear filters
                      </Button>
                    }
                  />
                ) : (
                  <TableEmptyRow
                    columns={columns}
                    title="No exams yet"
                    description="Teachers build exams from the question bank. Theirs appear here for approval before they can publish."
                  />
                )
              ) : (
                filtered.map((exam) => {
                  const actions = examActions(exam, {
                    isPrincipal: true,
                    questionCount: exam._count?.examQuestions ?? 0,
                    attemptCount: exam._count?.attempts ?? 0,
                  });
                  return (
                    <TableRow key={exam.id}>
                      <TableCell className="max-w-[13rem] pl-4 sm:max-w-[20rem]">
                        <button
                          type="button"
                          onClick={() => setSelectedId(exam.id)}
                          className="block w-full truncate text-left font-medium outline-none hover:underline focus-visible:underline"
                        >
                          {exam.title}
                        </button>
                        <p className="truncate text-xs text-muted-foreground">
                          {[examTypeLabel(exam.examType), exam.subject, formatDuration(exam.durationMinutes)]
                            .filter(Boolean)
                            .join(' · ')}
                          <span className="md:hidden">{exam.Class?.name ? ` · ${exam.Class.name}` : ''}</span>
                        </p>
                      </TableCell>
                      <TableCell className="hidden md:table-cell">{exam.Class?.name ?? '—'}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge status={actions.phase}>{phaseLabel(actions.phase)}</StatusBadge>
                          {actions.awaitingApproval && <StatusBadge status="pending">Awaiting approval</StatusBadge>}
                          {actions.sentBack && <StatusBadge status="rejected">Sent back</StatusBadge>}
                        </div>
                      </TableCell>
                      <TableCell className="hidden text-xs text-muted-foreground lg:table-cell">
                        {scheduleLabel(exam)}
                      </TableCell>
                      <TableCell className="hidden text-right tabular sm:table-cell">
                        {formatNumber(exam._count?.examQuestions ?? 0)}
                      </TableCell>
                      <TableCell className="text-right tabular">{formatNumber(exam._count?.attempts ?? 0)}</TableCell>
                      <TableCell className="pr-4 text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${exam.title}`}>
                              <MoreHorizontal />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onSelect={() => setSelectedId(exam.id)}>Open</DropdownMenuItem>
                            {actions.canApprove && (
                              <DropdownMenuItem onSelect={() => handleAction(exam, 'approve')}>
                                <Check />
                                Approve
                              </DropdownMenuItem>
                            )}
                            {actions.canSendBack && (
                              <DropdownMenuItem onSelect={() => handleAction(exam, 'reject')}>
                                <Ban />
                                Send back
                              </DropdownMenuItem>
                            )}
                            {actions.canPublish && !actions.publishBlocked && (
                              <DropdownMenuItem onSelect={() => handleAction(exam, 'publish')}>
                                <Send />
                                Publish
                              </DropdownMenuItem>
                            )}
                            {actions.canReschedule && (
                              <DropdownMenuItem onSelect={() => handleAction(exam, 'reschedule')}>
                                Change schedule
                              </DropdownMenuItem>
                            )}
                            {actions.canClose && (
                              <DropdownMenuItem onSelect={() => handleAction(exam, 'close')}>
                                <Square />
                                Close exam
                              </DropdownMenuItem>
                            )}
                            {actions.canReopen && (
                              <DropdownMenuItem onSelect={() => handleAction(exam, 'reopen')}>
                                <RotateCcw />
                                Move back to draft
                              </DropdownMenuItem>
                            )}
                            {actions.canDelete && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem variant="destructive" onSelect={() => handleAction(exam, 'delete')}>
                                  <Trash2 />
                                  Delete
                                </DropdownMenuItem>
                              </>
                            )}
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

      {dialogs}
    </>
  );
}
