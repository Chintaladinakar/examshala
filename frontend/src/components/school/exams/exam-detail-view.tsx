'use client';

import * as React from 'react';
import { ArrowLeft, Ban, Check, MoreHorizontal, Pencil, RotateCcw, Send, Square, Trash2 } from 'lucide-react';
import {
  examActions,
  examTypeLabel,
  phaseLabel,
  scheduleLabel,
  totalMarks,
  type Exam,
  type ExamDetail,
  type ExamResults,
} from '@/components/school/exams/exam-model';
import { ExamAuthoringSheet } from '@/components/school/exams/exam-authoring-sheet';
import { ExamResultsView } from '@/components/school/exams/exam-results';
import { difficultyLabel, optionList, questionTypeLabel } from '@/components/school/question-bank/question-model';
import { DetailList, Panel } from '@/components/app/panel';
import { PageHeader } from '@/components/app/page-header';
import { ErrorState } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { api } from '@/lib/api';
import { formatDateTime, formatDuration, pluralize } from '@/lib/format';

export type ExamAction = 'publish' | 'reschedule' | 'close' | 'reopen' | 'delete' | 'approve' | 'reject';

/**
 * One exam in full: what it is, the questions on it in order, and how students
 * did. Status changes are raised to the page, which owns the dialogs.
 */
export function ExamDetailView({
  examId,
  listRow,
  version,
  isPrincipal,
  onBack,
  onAction,
  onEdited,
}: {
  examId: string;
  /** The row this was opened from: header content while the detail loads. */
  listRow: Exam | undefined;
  /** Bumped by the page after a status change to reload. */
  version: number;
  isPrincipal: boolean;
  onBack: () => void;
  onAction: (exam: Exam, action: ExamAction) => void;
  /** Called with the saved exam after an edit, so the list row follows it. */
  onEdited: (exam: Exam) => void;
}) {
  const [detail, setDetail] = React.useState<ExamDetail | null>(null);
  const [results, setResults] = React.useState<ExamResults | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);
  const [resultsError, setResultsError] = React.useState<unknown>(null);
  const [resultsLoading, setResultsLoading] = React.useState(true);
  const [tab, setTab] = React.useState('overview');
  // The edit sheet lives here rather than on the page: only this view has the
  // exam's questions loaded, which is what the sheet prefills from.
  const [editOpen, setEditOpen] = React.useState(false);

  const loadResults = React.useCallback(async () => {
    setResultsLoading(true);
    setResultsError(null);
    try {
      setResults(await api.get<ExamResults>(`/api/exams/${examId}/results`));
    } catch (err) {
      setResultsError(err);
    } finally {
      setResultsLoading(false);
    }
  }, [examId]);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setDetail(await api.get<ExamDetail>(`/api/exams/${examId}`));
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [examId]);

  React.useEffect(() => {
    void load();
    void loadResults();
  }, [load, loadResults, version]);

  const exam = detail ?? listRow;
  const questions = detail?.examQuestions ?? [];
  const marks = totalMarks(questions.map((q) => ({ marks: q.marks })));
  const attemptCount = listRow?._count?.attempts ?? results?.attemptCount ?? 0;
  const actions = exam
    ? examActions(exam, { isPrincipal, questionCount: detail ? questions.length : (listRow?._count?.examQuestions ?? 0), attemptCount })
    : null;

  const backButton = (
    <button
      type="button"
      onClick={onBack}
      className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:text-foreground"
    >
      <ArrowLeft className="size-3.5" />
      All exams
    </button>
  );

  if (error && !exam) {
    return (
      <>
        {backButton}
        <Panel flush>
          <ErrorState error={error} title="This exam didn’t load" onRetry={() => void load()} />
        </Panel>
      </>
    );
  }

  if (!exam || !actions) {
    return (
      <>
        {backButton}
        <div className="space-y-6">
          <div className="space-y-2">
            <Skeleton className="h-7 w-64" />
            <Skeleton className="h-4 w-80 max-w-full" />
          </div>
          <Panel>
            <div className="space-y-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-4 w-full" />
              ))}
            </div>
          </Panel>
        </div>
      </>
    );
  }

  const publishButton = actions.canPublish ? (
    actions.publishBlocked ? (
      <Tooltip>
        <TooltipTrigger asChild>
          <span tabIndex={0}>
            <Button disabled>
              <Send />
              Publish
            </Button>
          </span>
        </TooltipTrigger>
        <TooltipContent>{actions.publishBlocked}</TooltipContent>
      </Tooltip>
    ) : (
      <Button onClick={() => onAction(exam, 'publish')}>
        <Send />
        Publish
      </Button>
    )
  ) : (
    <Button variant="outline" onClick={() => onAction(exam, 'reschedule')}>
      Change schedule
    </Button>
  );

  return (
    <>
      {backButton}
      <PageHeader
        title={exam.title}
        description={[exam.Class?.name, examTypeLabel(exam.examType), exam.subject].filter(Boolean).join(' · ')}
        actions={
          <>
            {actions.canApprove && (
              <Button variant="outline" onClick={() => onAction(exam, 'approve')}>
                <Check />
                Approve
              </Button>
            )}
            {publishButton}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="More exam actions">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem disabled={!detail} onSelect={() => setEditOpen(true)}>
                  <Pencil />
                  Edit exam
                </DropdownMenuItem>
                {actions.canSendBack && (
                  <DropdownMenuItem onSelect={() => onAction(exam, 'reject')}>
                    <Ban />
                    Send back for changes
                  </DropdownMenuItem>
                )}
                {actions.canClose && (
                  <DropdownMenuItem onSelect={() => onAction(exam, 'close')}>
                    <Square />
                    Close exam
                  </DropdownMenuItem>
                )}
                {actions.canReopen && (
                  <DropdownMenuItem onSelect={() => onAction(exam, 'reopen')}>
                    <RotateCcw />
                    Move back to draft
                  </DropdownMenuItem>
                )}
                {actions.canDelete && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onSelect={() => onAction(exam, 'delete')}>
                      <Trash2 />
                      Delete exam
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={actions.phase}>{phaseLabel(actions.phase)}</StatusBadge>
          {actions.awaitingApproval && <StatusBadge status="pending">Awaiting approval</StatusBadge>}
          {actions.sentBack && <StatusBadge status="rejected">Sent back</StatusBadge>}
        </div>
      </PageHeader>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="questions">Questions</TabsTrigger>
          <TabsTrigger value="results">Results</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6 pt-2">
          {actions.sentBack && exam.reviewNote && (
            <Panel title="Sent back for changes">
              <p className="text-sm text-muted-foreground">{exam.reviewNote}</p>
            </Panel>
          )}
          <Panel title="Details">
            <DetailList
              items={[
                { label: 'Class', value: exam.Class?.name ?? '—' },
                { label: 'Type', value: examTypeLabel(exam.examType) },
                { label: 'Subject', value: exam.subject || '—' },
                { label: 'Duration', value: formatDuration(exam.durationMinutes) },
                { label: 'Questions', value: loading && !detail ? '—' : pluralize(questions.length, 'question') },
                { label: 'Total marks', value: loading && !detail ? '—' : marks },
                { label: 'Pass mark', value: exam.passingPercentage != null ? `${exam.passingPercentage}%` : 'Not set' },
                { label: 'Schedule', value: scheduleLabel(exam) },
                {
                  label: 'Shuffling',
                  value:
                    [exam.shuffleQuestions ? 'Questions' : null, exam.shuffleOptions ? 'Options' : null]
                      .filter(Boolean)
                      .join(' and ') || 'Off',
                },
                { label: 'Created', value: exam.createdAt ? formatDateTime(exam.createdAt) : '—' },
              ]}
            />
          </Panel>
          {exam.description && (
            <Panel title="Instructions" description="Shown to students before they start.">
              <p className="text-sm whitespace-pre-wrap">{exam.description}</p>
            </Panel>
          )}
        </TabsContent>

        <TabsContent value="questions" className="pt-2">
          <Panel
            title={loading && !detail ? 'Questions' : `${pluralize(questions.length, 'question')} · ${marks} marks`}
            description={exam.shuffleQuestions ? 'Students see these in a random order.' : 'Students see these in this order.'}
            flush
          >
            {loading && !detail ? (
              <div className="space-y-4 p-4 md:p-5">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-5 w-full" />
                ))}
              </div>
            ) : questions.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-muted-foreground md:px-5">
                This exam has no questions, so it cannot be published.
              </p>
            ) : (
              <ol className="divide-y">
                {questions.map((eq, index) => {
                  const options = optionList(eq.Question.options);
                  return (
                    <li key={eq.id} className="flex gap-3 px-4 py-3.5 md:px-5">
                      <span className="w-5 shrink-0 text-sm text-muted-foreground tabular">{index + 1}</span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm">{eq.Question.questionText}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {[
                            questionTypeLabel(eq.Question.type),
                            difficultyLabel(eq.Question.difficulty),
                            eq.Question.subject,
                            options.length > 0 ? `${options.length} options` : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs text-muted-foreground tabular">
                        {eq.marks} {eq.marks === 1 ? 'mark' : 'marks'}
                        {eq.negativeMarks > 0 && <span className="block text-right">−{eq.negativeMarks} wrong</span>}
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </Panel>
        </TabsContent>

        <TabsContent value="results" className="pt-2">
          <ExamResultsView
            exam={exam}
            results={results}
            loading={resultsLoading}
            error={resultsError}
            onRetry={() => void loadResults()}
          />
        </TabsContent>
      </Tabs>

      {detail && (
        <ExamAuthoringSheet
          open={editOpen}
          onOpenChange={setEditOpen}
          classes={detail.Class ? [detail.Class] : []}
          exam={detail}
          attemptCount={attemptCount}
          isPrincipal={isPrincipal}
          onUpdated={(updated) => {
            setDetail(updated);
            onEdited(updated);
          }}
        />
      )}
    </>
  );
}
