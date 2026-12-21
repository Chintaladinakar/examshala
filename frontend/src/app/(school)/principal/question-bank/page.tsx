'use client';

import * as React from 'react';
import { Ban, Check, ClipboardCheck, RotateCw } from 'lucide-react';
import { toast } from 'sonner';
import { ReviewDialog, type ReviewAction } from '@/components/school/exams/review-dialog';
import { QuestionDetailDialog, reviewStatusLabel } from '@/components/school/oversight/question-detail-dialog';
import { PrincipalOnly } from '@/components/school/people/people-shared';
import {
  DIFFICULTIES,
  QUESTION_TYPES,
  REVIEW_STATUSES,
  difficultyLabel,
  questionTypeLabel,
  questionsPath,
  type Question,
  type QuestionFilters,
} from '@/components/school/question-bank/question-model';
import { TableEmptyRow, TableFrame, TableLoadingRows } from '@/components/app/data-table';
import { PageHeader } from '@/components/app/page-header';
import { Panel } from '@/components/app/panel';
import { ErrorState } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { SearchInput, Toolbar } from '@/components/app/toolbar';
import { useSchool } from '@/components/shell/school-shell';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '@/lib/api';
import { serverErrorMessage } from '@/lib/error-handler';
import { formatRelative, pluralize } from '@/lib/format';

const ALL = '__all__';
const PAGE_SIZE = 50;
const QUEUE_SIZE = 50;

/**
 * Oversight of the institution's question bank: the submissions waiting for
 * approval first, then the whole bank to read. Questions are written and edited
 * by their authors, so nothing here changes a question's content.
 */
export default function PrincipalQuestionBankPage() {
  const { principalMode } = useSchool();

  const [queue, setQueue] = React.useState<Question[]>([]);
  const [queueLoading, setQueueLoading] = React.useState(true);
  const [queueError, setQueueError] = React.useState<unknown>(null);

  const [bank, setBank] = React.useState<Question[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [error, setError] = React.useState<unknown>(null);
  const [hasMore, setHasMore] = React.useState(false);
  const [page, setPage] = React.useState(1);

  const [search, setSearch] = React.useState('');
  const [subject, setSubject] = React.useState(ALL);
  const [type, setType] = React.useState(ALL);
  const [difficulty, setDifficulty] = React.useState(ALL);
  const [status, setStatus] = React.useState(ALL);
  const [subjectOptions, setSubjectOptions] = React.useState<string[]>([]);

  const [reading, setReading] = React.useState<Question | null>(null);
  const [review, setReview] = React.useState<{ question: Question; action: ReviewAction } | null>(null);

  const rememberSubjects = React.useCallback((rows: Question[]) => {
    setSubjectOptions((prev) => {
      const next = new Set(prev);
      for (const q of rows) if (q.subject?.trim()) next.add(q.subject.trim());
      return Array.from(next).sort((a, b) => a.localeCompare(b));
    });
  }, []);

  const filters = React.useMemo<QuestionFilters>(
    () => ({
      search,
      subject: subject === ALL ? undefined : subject,
      type: type === ALL ? undefined : type,
      difficulty: difficulty === ALL ? undefined : difficulty,
      reviewStatus: status === ALL ? undefined : status,
    }),
    [search, subject, type, difficulty, status]
  );

  const filtersActive =
    search.trim() !== '' || subject !== ALL || type !== ALL || difficulty !== ALL || status !== ALL;

  const loadQueue = React.useCallback(async () => {
    setQueueLoading(true);
    setQueueError(null);
    try {
      const rows = await api.get<Question[]>(questionsPath({ reviewStatus: 'pending' }, 1, QUEUE_SIZE));
      const list = Array.isArray(rows) ? rows : [];
      setQueue(list);
      rememberSubjects(list);
    } catch (err) {
      setQueueError(err);
    } finally {
      setQueueLoading(false);
    }
  }, [rememberSubjects]);

  const loadBank = React.useCallback(
    async (nextPage: number, mode: 'replace' | 'append') => {
      if (mode === 'replace') {
        setLoading(true);
        setError(null);
      } else {
        setLoadingMore(true);
      }
      try {
        const rows = await api.get<Question[]>(questionsPath(filters, nextPage, PAGE_SIZE));
        const list = Array.isArray(rows) ? rows : [];
        setBank((prev) => (mode === 'append' ? [...prev, ...list] : list));
        setHasMore(list.length === PAGE_SIZE);
        setPage(nextPage);
        rememberSubjects(list);
      } catch (err) {
        if (mode === 'replace') setError(err);
        else toast.error(serverErrorMessage(err, 'load'));
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [filters, rememberSubjects]
  );

  React.useEffect(() => {
    if (principalMode) void loadQueue();
    else setQueueLoading(false);
  }, [principalMode, loadQueue]);

  React.useEffect(() => {
    if (!principalMode) {
      setLoading(false);
      return;
    }
    const t = window.setTimeout(() => void loadBank(1, 'replace'), 200);
    return () => window.clearTimeout(t);
  }, [principalMode, loadBank]);

  function clearFilters() {
    setSearch('');
    setSubject(ALL);
    setType(ALL);
    setDifficulty(ALL);
    setStatus(ALL);
  }

  async function submitReview(question: Question, action: ReviewAction, note: string | undefined) {
    try {
      const updated = await api.patch<Question>(`/api/questions/${question.id}/review`, {
        action,
        reviewNote: note,
      });
      setQueue((prev) => prev.filter((q) => q.id !== question.id));
      setBank((prev) => prev.map((q) => (q.id === question.id ? { ...q, ...updated } : q)));
      toast.success(action === 'approve' ? 'Question approved' : 'Sent back to the author');
    } catch (err) {
      toast.error(serverErrorMessage(err, 'update'));
      throw err;
    }
  }

  if (!principalMode) {
    return <PrincipalOnly title="Question bank" what="Approving question bank submissions" />;
  }

  const columns = 5;

  return (
    <>
      <PageHeader
        title="Question bank"
        description={
          queueLoading
            ? 'Every question teachers have written for this institution.'
            : queue.length === 0
              ? 'Every question teachers have written for this institution. Nothing is waiting for approval.'
              : `${pluralize(queue.length, 'question')} waiting for your approval.`
        }
        actions={
          <Button
            variant="outline"
            onClick={() => {
              void loadQueue();
              void loadBank(1, 'replace');
            }}
            disabled={loading || queueLoading}
          >
            <RotateCw className={loading || queueLoading ? 'animate-spin' : undefined} />
            Refresh
          </Button>
        }
      />

      <Panel
        title="Waiting for approval"
        description="A question a teacher submits counts as approved content only once you approve it."
        flush
      >
        {queueLoading ? (
          <div className="space-y-3 p-4 md:p-5">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : queueError ? (
          <ErrorState error={queueError} title="The queue didn’t load" onRetry={() => void loadQueue()} />
        ) : queue.length === 0 ? (
          <p className="flex items-center gap-2 px-4 py-4 text-sm text-muted-foreground md:px-5">
            <ClipboardCheck className="size-4 shrink-0" />
            Nothing is waiting. New questions from teachers appear here.
          </p>
        ) : (
          <ul className="divide-y">
            {queue.map((question) => (
              <li key={question.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3.5 md:px-5">
                <div className="min-w-0 flex-1 basis-full md:basis-auto">
                  <button
                    type="button"
                    onClick={() => setReading(question)}
                    className="block w-full text-left outline-none focus-visible:underline"
                  >
                    <span className="line-clamp-2 text-sm font-medium">{question.questionText}</span>
                  </button>
                  <p className="mt-1 truncate text-xs text-muted-foreground" suppressHydrationWarning>
                    {[
                      question.subject,
                      questionTypeLabel(question.type),
                      difficultyLabel(question.difficulty),
                      question.CreatedBy?.name,
                      question.createdAt ? formatRelative(question.createdAt) : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setReading(question)}>
                    Read it
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setReview({ question, action: 'reject' })}>
                    <Ban />
                    Send back
                  </Button>
                  <Button size="sm" onClick={() => setReview({ question, action: 'approve' })}>
                    <Check />
                    Approve
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <h2 className="mt-8 mb-3 text-sm font-medium">All questions</h2>

      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search question text" />
        <Select value={subject} onValueChange={setSubject}>
          <SelectTrigger className="w-36" aria-label="Filter by subject">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All subjects</SelectItem>
            {subjectOptions.map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={type} onValueChange={setType}>
          <SelectTrigger className="w-36" aria-label="Filter by type">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All types</SelectItem>
            {QUESTION_TYPES.map((t) => (
              <SelectItem key={t.value} value={t.value}>
                {t.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={difficulty} onValueChange={setDifficulty}>
          <SelectTrigger className="w-32" aria-label="Filter by difficulty">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Any difficulty</SelectItem>
            {DIFFICULTIES.map((d) => (
              <SelectItem key={d} value={d}>
                {difficultyLabel(d)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-40" aria-label="Filter by approval">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Any approval</SelectItem>
            {REVIEW_STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {reviewStatusLabel(s)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Toolbar>

      {error && !loading ? (
        <TableFrame>
          <ErrorState error={error} title="The bank didn’t load" onRetry={() => void loadBank(1, 'replace')} />
        </TableFrame>
      ) : (
        <div className="space-y-4">
          <TableFrame>
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-4">Question</TableHead>
                  <TableHead className="hidden md:table-cell">Type</TableHead>
                  <TableHead className="hidden lg:table-cell">Difficulty</TableHead>
                  <TableHead>Approval</TableHead>
                  <TableHead className="hidden pr-4 text-right sm:table-cell">Written by</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableLoadingRows columns={columns} />
                ) : bank.length === 0 ? (
                  filtersActive ? (
                    <TableEmptyRow
                      columns={columns}
                      title="No questions match"
                      description="Try a different search, or widen the filters."
                      action={
                        <Button variant="ghost" onClick={clearFilters}>
                          Clear filters
                        </Button>
                      }
                    />
                  ) : (
                    <TableEmptyRow
                      columns={columns}
                      title="The question bank is empty"
                      description="Teachers write questions in their own question bank, and exams draw from it. Submissions appear here for approval."
                    />
                  )
                ) : (
                  bank.map((question) => (
                    <TableRow key={question.id}>
                      <TableCell className="pl-4 align-top whitespace-normal">
                        <div className="w-[15rem] sm:w-[24rem]">
                          <button
                            type="button"
                            onClick={() => setReading(question)}
                            className="block w-full text-left outline-none focus-visible:underline"
                          >
                            <span className="line-clamp-2 font-medium">{question.questionText}</span>
                          </button>
                          <p className="mt-1 truncate text-xs text-muted-foreground">
                            {[question.subject, question.chapter, question.topic].filter(Boolean).join(' · ')}
                            <span className="md:hidden"> · {questionTypeLabel(question.type)}</span>
                          </p>
                          {question.reviewStatus === 'rejected' && question.reviewNote && (
                            <p className="mt-1 text-xs text-muted-foreground">Sent back: {question.reviewNote}</p>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="hidden align-top text-muted-foreground md:table-cell">
                        {questionTypeLabel(question.type)}
                      </TableCell>
                      <TableCell className="hidden align-top text-muted-foreground lg:table-cell">
                        {difficultyLabel(question.difficulty)}
                      </TableCell>
                      <TableCell className="align-top">
                        <StatusBadge status={question.reviewStatus}>
                          {reviewStatusLabel(question.reviewStatus)}
                        </StatusBadge>
                      </TableCell>
                      <TableCell className="hidden pr-4 text-right align-top text-muted-foreground sm:table-cell">
                        {question.CreatedBy?.name ?? '—'}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableFrame>

          {hasMore && !loading && (
            <div className="flex justify-center">
              <Button variant="outline" onClick={() => void loadBank(page + 1, 'append')} disabled={loadingMore}>
                {loadingMore && <Spinner />}
                Load more
              </Button>
            </div>
          )}
        </div>
      )}

      <QuestionDetailDialog
        question={reading}
        canReview
        onOpenChange={(open) => !open && setReading(null)}
        onReview={(question, action) => {
          setReading(null);
          setReview({ question, action });
        }}
      />

      {review && (
        <ReviewDialog
          open
          onOpenChange={(open) => !open && setReview(null)}
          action={review.action}
          subject={review.question.questionText}
          onSubmit={(note) => submitReview(review.question, review.action, note)}
        />
      )}
    </>
  );
}
