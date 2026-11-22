'use client';

import * as React from 'react';
import { Ban, Check, MoreHorizontal, Plus, RotateCcw, RotateCw, Send, Square, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ExamAuthoringSheet } from '@/components/school/exams/exam-authoring-sheet';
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
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { TableEmptyRow, TableFrame, TableLoadingRows } from '@/components/app/data-table';
import { PageHeader } from '@/components/app/page-header';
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { api } from '@/lib/api';
import { getUserFriendlyErrorMessage } from '@/lib/error-handler';
import { formatDuration, formatNumber, pluralize } from '@/lib/format';

const ALL = '__all__';

export default function ExamsPage() {
  const { isPrincipal } = useSchool();

  const [exams, setExams] = React.useState<Exam[]>([]);
  const [classes, setClasses] = React.useState<ClassLite[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);

  const [search, setSearch] = React.useState('');
  const [phaseFilter, setPhaseFilter] = React.useState<string>(ALL);
  const [classFilter, setClassFilter] = React.useState<string>(ALL);

  const [authoringOpen, setAuthoringOpen] = React.useState(false);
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
    void load();
  }, [load]);

  function applyUpdate(updated: Exam) {
    setExams((prev) => prev.map((e) => (e.id === updated.id ? { ...e, ...updated } : e)));
    setDetailVersion((v) => v + 1);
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
        // Not destructive, so it runs without a confirmation; setStatus already
        // reports failures with a toast.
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

  async function setStatus(exam: Exam, status: 'draft' | 'archived') {
    try {
      const updated = await api.patch<Exam>(`/api/exams/${exam.id}/status`, { status });
      applyUpdate(updated);
      toast.success(status === 'archived' ? 'Exam closed' : 'Exam moved back to draft');
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: 'update' }));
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
      toast.error(getUserFriendlyErrorMessage(err, { action: 'delete' }));
      throw err;
    }
  }

  async function submitReview(exam: Exam, action: ReviewAction, note: string | undefined) {
    try {
      const updated = await api.patch<Exam>(`/api/exams/${exam.id}/review`, { action, reviewNote: note });
      applyUpdate(updated);
      toast.success(action === 'approve' ? 'Exam approved' : 'Sent back to the author');
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: 'update' }));
      throw err;
    }
  }

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return exams.filter((e) => {
      const matchText = !q || `${e.title} ${e.subject ?? ''} ${e.Class?.name ?? ''}`.toLowerCase().includes(q);
      const matchPhase = phaseFilter === ALL || examPhase(e) === phaseFilter;
      const matchClass = classFilter === ALL || e.Class?.id === classFilter;
      return matchText && matchPhase && matchClass;
    });
  }, [exams, search, phaseFilter, classFilter]);

  const counts = React.useMemo(() => {
    const byPhase = { draft: 0, scheduled: 0, live: 0, completed: 0, closed: 0 };
    let awaiting = 0;
    for (const e of exams) {
      byPhase[examPhase(e)] += 1;
      if (e.reviewStatus === 'pending') awaiting += 1;
    }
    return { byPhase, awaiting };
  }, [exams]);

  const filtersActive = search.trim() !== '' || phaseFilter !== ALL || classFilter !== ALL;
  const selected = selectedId ? exams.find((e) => e.id === selectedId) : undefined;
  const columns = 7;

  if (selectedId) {
    return (
      <>
        <ExamDetailView
          examId={selectedId}
          listRow={selected}
          version={detailVersion}
          isPrincipal={isPrincipal}
          onBack={() => setSelectedId(null)}
          onAction={handleAction}
          onEdited={applyUpdate}
        />
        <ExamDialogs
          schedule={schedule}
          setSchedule={setSchedule}
          review={review}
          setReview={setReview}
          confirm={confirm}
          setConfirm={setConfirm}
          applyUpdate={applyUpdate}
          setStatus={setStatus}
          remove={remove}
          submitReview={submitReview}
        />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Exams"
        description={
          loading
            ? 'Build exams from your question bank, schedule them, and read the results.'
            : `${pluralize(exams.length, 'exam')} in your classes${counts.awaiting > 0 ? `, ${counts.awaiting} awaiting approval` : ''}.`
        }
        actions={
          classes.length === 0 && !loading ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <span tabIndex={0}>
                  <Button disabled>
                    <Plus />
                    New exam
                  </Button>
                </span>
              </TooltipTrigger>
              <TooltipContent>You need a class before you can set an exam. Ask your principal to assign you one.</TooltipContent>
            </Tooltip>
          ) : (
            <Button onClick={() => setAuthoringOpen(true)} disabled={loading}>
              <Plus />
              New exam
            </Button>
          )
        }
      />

      {loading ? (
        <StatSkeleton />
      ) : (
        <StatStrip
          stats={[
            { label: 'Live now', value: formatNumber(counts.byPhase.live) },
            { label: 'Scheduled', value: formatNumber(counts.byPhase.scheduled) },
            { label: 'Drafts', value: formatNumber(counts.byPhase.draft) },
            {
              label: 'Awaiting approval',
              value: formatNumber(counts.awaiting),
              hint: counts.awaiting > 0 && !isPrincipal ? 'A principal has to approve these' : undefined,
            },
          ]}
        />
      )}

      <Toolbar className="mt-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search by title or subject" />
        <Select value={phaseFilter} onValueChange={setPhaseFilter}>
          <SelectTrigger className="w-40" aria-label="Filter by status">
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
                    description="An exam takes questions from your bank, runs for a set time, and marks itself where it can."
                    action={
                      <Button onClick={() => setAuthoringOpen(true)} disabled={classes.length === 0}>
                        <Plus />
                        New exam
                      </Button>
                    }
                  />
                )
              ) : (
                filtered.map((exam) => {
                  const actions = examActions(exam, {
                    isPrincipal,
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

      <ExamAuthoringSheet
        open={authoringOpen}
        onOpenChange={setAuthoringOpen}
        classes={classes}
        onCreated={(exam) => {
          void load();
          setSelectedId(exam.id);
        }}
      />

      <ExamDialogs
        schedule={schedule}
        setSchedule={setSchedule}
        review={review}
        setReview={setReview}
        confirm={confirm}
        setConfirm={setConfirm}
        applyUpdate={applyUpdate}
        setStatus={setStatus}
        remove={remove}
        submitReview={submitReview}
      />
    </>
  );
}

/** The dialogs every exam action opens, shared by the list and the detail view. */
function ExamDialogs({
  schedule,
  setSchedule,
  review,
  setReview,
  confirm,
  setConfirm,
  applyUpdate,
  setStatus,
  remove,
  submitReview,
}: {
  schedule: { exam: Exam; mode: 'publish' | 'reschedule' } | null;
  setSchedule: (next: null) => void;
  review: { exam: Exam; action: ReviewAction } | null;
  setReview: (next: null) => void;
  confirm: { exam: Exam; kind: 'close' | 'delete' } | null;
  setConfirm: (next: null) => void;
  applyUpdate: (exam: Exam) => void;
  setStatus: (exam: Exam, status: 'draft' | 'archived') => Promise<void>;
  remove: (exam: Exam) => Promise<void>;
  submitReview: (exam: Exam, action: ReviewAction, note: string | undefined) => Promise<void>;
}) {
  return (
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
            ? 'The exam and its questions list are removed. This cannot be undone.'
            : 'Students can no longer start or continue this exam. Results stay, and you can move it back to draft later.'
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
}
