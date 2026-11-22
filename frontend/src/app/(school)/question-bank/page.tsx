'use client';

import * as React from 'react';
import { Archive, Ban, Check, MoreHorizontal, Pencil, Plus, RotateCw, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { ReviewDialog, type ReviewAction } from '@/components/school/exams/review-dialog';
import { BulkImportDialog } from '@/components/school/question-bank/bulk-import-dialog';
import { QuestionEditorSheet } from '@/components/school/question-bank/question-editor-sheet';
import {
  DIFFICULTIES,
  QUESTION_TYPES,
  REVIEW_STATUSES,
  type Question,
  type QuestionFilters,
  answerText,
  difficultyLabel,
  optionList,
  questionTypeLabel,
  questionsPath,
} from '@/components/school/question-bank/question-model';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { TableEmptyRow, TableFrame, TableLoadingRows } from '@/components/app/data-table';
import { PageHeader } from '@/components/app/page-header';
import { ErrorState } from '@/components/app/states';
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
import { Spinner } from '@/components/ui/spinner';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '@/lib/api';
import { getUserFriendlyErrorMessage } from '@/lib/error-handler';
import { pluralize } from '@/lib/format';

const ALL = '__all__';
const PAGE_SIZE = 50;

export default function QuestionBankPage() {
  const { isPrincipal } = useSchool();

  const [questions, setQuestions] = React.useState<Question[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [error, setError] = React.useState<unknown>(null);
  const [hasMore, setHasMore] = React.useState(false);
  const [page, setPage] = React.useState(1);

  const [search, setSearch] = React.useState('');
  const [subject, setSubject] = React.useState(ALL);
  const [type, setType] = React.useState(ALL);
  const [difficulty, setDifficulty] = React.useState(ALL);
  const [reviewStatus, setReviewStatus] = React.useState(ALL);

  const [editor, setEditor] = React.useState<{ open: boolean; question: Question | null }>({ open: false, question: null });
  const [importOpen, setImportOpen] = React.useState(false);
  const [review, setReview] = React.useState<{ question: Question; action: ReviewAction } | null>(null);
  const [toArchive, setToArchive] = React.useState<Question | null>(null);

  // Subjects are free text on a question, so the filter offers the ones already
  // seen in this workspace rather than a fixed list.
  const [subjectOptions, setSubjectOptions] = React.useState<string[]>([]);

  const filters = React.useMemo<QuestionFilters>(
    () => ({
      search,
      subject: subject === ALL ? undefined : subject,
      type: type === ALL ? undefined : type,
      difficulty: difficulty === ALL ? undefined : difficulty,
      reviewStatus: reviewStatus === ALL ? undefined : reviewStatus,
    }),
    [search, subject, type, difficulty, reviewStatus]
  );

  const filtersActive = search.trim() !== '' || subject !== ALL || type !== ALL || difficulty !== ALL || reviewStatus !== ALL;

  const rememberSubjects = React.useCallback((rows: Question[]) => {
    setSubjectOptions((prev) => {
      const next = new Set(prev);
      for (const q of rows) if (q.subject?.trim()) next.add(q.subject.trim());
      return Array.from(next).sort((a, b) => a.localeCompare(b));
    });
  }, []);

  const load = React.useCallback(
    async (nextPage: number, mode: 'replace' | 'append') => {
      if (mode === 'replace') setLoading(true);
      else setLoadingMore(true);
      if (mode === 'replace') setError(null);
      try {
        const rows = await api.get<Question[]>(questionsPath(filters, nextPage, PAGE_SIZE));
        const list = Array.isArray(rows) ? rows : [];
        setQuestions((prev) => (mode === 'append' ? [...prev, ...list] : list));
        setHasMore(list.length === PAGE_SIZE);
        setPage(nextPage);
        rememberSubjects(list);
      } catch (err) {
        if (mode === 'replace') setError(err);
        else toast.error(getUserFriendlyErrorMessage(err, { action: 'load' }));
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [filters, rememberSubjects]
  );

  React.useEffect(() => {
    const t = window.setTimeout(() => void load(1, 'replace'), 200);
    return () => window.clearTimeout(t);
  }, [load]);

  function clearFilters() {
    setSearch('');
    setSubject(ALL);
    setType(ALL);
    setDifficulty(ALL);
    setReviewStatus(ALL);
  }

  async function submitReview(question: Question, action: ReviewAction, note: string | undefined) {
    try {
      const updated = await api.patch<Question>(`/api/questions/${question.id}/review`, { action, reviewNote: note });
      setQuestions((prev) => prev.map((q) => (q.id === question.id ? { ...q, ...updated } : q)));
      toast.success(action === 'approve' ? 'Question approved' : 'Sent back to the author');
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: 'update' }));
      throw err;
    }
  }

  async function archive(question: Question) {
    try {
      await api.delete(`/api/questions/${question.id}`);
      setQuestions((prev) => prev.filter((q) => q.id !== question.id));
      toast.success('Question archived');
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: 'delete' }));
      throw err;
    }
  }

  const pendingCount = questions.filter((q) => q.reviewStatus === 'pending').length;
  const columns = 5;

  return (
    <>
      <PageHeader
        title="Question bank"
        description={
          loading
            ? 'Reusable questions for your exams.'
            : `${pluralize(questions.length, 'question')}${hasMore ? ' loaded so far' : ''}${
                pendingCount > 0 ? `, ${pendingCount} awaiting approval` : ''
              }.`
        }
        actions={
          <>
            <Button variant="outline" onClick={() => setImportOpen(true)}>
              <Upload />
              Import
            </Button>
            <Button onClick={() => setEditor({ open: true, question: null })}>
              <Plus />
              New question
            </Button>
          </>
        }
      />

      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search question text" />
        <Select value={subject} onValueChange={setSubject}>
          <SelectTrigger className="w-40" aria-label="Filter by subject">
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
          <SelectTrigger className="w-40" aria-label="Filter by type">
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
          <SelectTrigger className="w-36" aria-label="Filter by difficulty">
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
        <Select value={reviewStatus} onValueChange={setReviewStatus}>
          <SelectTrigger className="w-40" aria-label="Filter by approval status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Any status</SelectItem>
            {REVIEW_STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {s === 'pending' ? 'Awaiting approval' : s === 'approved' ? 'Approved' : 'Sent back'}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => void load(1, 'replace')}
          aria-label="Refresh"
          className="ml-auto"
        >
          <RotateCw className={loading ? 'animate-spin' : undefined} />
        </Button>
      </Toolbar>

      {error && !loading ? (
        <TableFrame>
          <ErrorState error={error} onRetry={() => void load(1, 'replace')} />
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
                  <TableHead>Status</TableHead>
                  <TableHead className="w-12 pr-4" aria-label="Actions" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableLoadingRows columns={columns} />
                ) : questions.length === 0 ? (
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
                      title="Your question bank is empty"
                      description="Write questions once and reuse them across exams, or import a set you already have."
                      action={
                        <div className="flex flex-wrap justify-center gap-2">
                          <Button variant="outline" onClick={() => setImportOpen(true)}>
                            <Upload />
                            Import questions
                          </Button>
                          <Button onClick={() => setEditor({ open: true, question: null })}>
                            <Plus />
                            New question
                          </Button>
                        </div>
                      }
                    />
                  )
                ) : (
                  questions.map((q) => {
                    const options = optionList(q.options);
                    const answer = answerText(q.correctAnswer);
                    return (
                      <TableRow key={q.id}>
                        <TableCell className="pl-4 align-top whitespace-normal">
                          {/* Narrow enough that the status and the row menu
                              still fit across a 360px phone. */}
                          <div className="w-44 min-[480px]:w-[15rem] sm:w-[22rem]">
                            <button
                              type="button"
                              onClick={() => setEditor({ open: true, question: q })}
                              className="block w-full text-left outline-none focus-visible:underline"
                            >
                              <span className="line-clamp-2 font-medium">{q.questionText}</span>
                            </button>
                            <p className="mt-1 truncate text-xs text-muted-foreground">
                              {[q.subject, q.chapter, q.topic].filter(Boolean).join(' · ')}
                              <span className="md:hidden"> · {questionTypeLabel(q.type)}</span>
                            </p>
                            {options.length > 0 && answer && (
                              <p className="mt-1 truncate text-xs text-muted-foreground">
                                {options.length} options · answer: <span className="text-foreground">{answer}</span>
                              </p>
                            )}
                            {q.reviewStatus === 'rejected' && q.reviewNote && (
                              <p className="mt-1 text-xs text-destructive">Sent back: {q.reviewNote}</p>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="hidden align-top text-muted-foreground md:table-cell">
                          {questionTypeLabel(q.type)}
                        </TableCell>
                        <TableCell className="hidden align-top text-muted-foreground lg:table-cell">
                          {difficultyLabel(q.difficulty)}
                        </TableCell>
                        <TableCell className="align-top">
                          <StatusBadge status={q.reviewStatus}>
                            {q.reviewStatus === 'pending' ? (
                              <>
                                <span className="sm:hidden">Pending</span>
                                <span className="hidden sm:inline">Awaiting approval</span>
                              </>
                            ) : q.reviewStatus === 'rejected' ? (
                              'Sent back'
                            ) : (
                              'Approved'
                            )}
                          </StatusBadge>
                        </TableCell>
                        <TableCell className="pr-4 text-right align-top">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon-sm" aria-label="Question actions">
                                <MoreHorizontal />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onSelect={() => setEditor({ open: true, question: q })}>
                                <Pencil />
                                Edit
                              </DropdownMenuItem>
                              {isPrincipal && q.reviewStatus !== 'approved' && (
                                <DropdownMenuItem onSelect={() => setReview({ question: q, action: 'approve' })}>
                                  <Check />
                                  Approve
                                </DropdownMenuItem>
                              )}
                              {isPrincipal && q.reviewStatus === 'pending' && (
                                <DropdownMenuItem onSelect={() => setReview({ question: q, action: 'reject' })}>
                                  <Ban />
                                  Send back
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuSeparator />
                              <DropdownMenuItem variant="destructive" onSelect={() => setToArchive(q)}>
                                <Archive />
                                Archive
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

          {hasMore && !loading && (
            <div className="flex justify-center">
              <Button variant="outline" onClick={() => void load(page + 1, 'append')} disabled={loadingMore}>
                {loadingMore && <Spinner />}
                Load more
              </Button>
            </div>
          )}
        </div>
      )}

      <QuestionEditorSheet
        open={editor.open}
        onOpenChange={(open) => setEditor((prev) => ({ ...prev, open }))}
        question={editor.question}
        subjectOptions={subjectOptions}
        onSaved={(saved, mode) => {
          if (mode === 'update') {
            setQuestions((prev) => prev.map((q) => (q.id === saved.id ? { ...q, ...saved } : q)));
            rememberSubjects([saved]);
          } else {
            void load(1, 'replace');
          }
        }}
      />

      <BulkImportDialog open={importOpen} onOpenChange={setImportOpen} onImported={() => void load(1, 'replace')} />

      {review && (
        <ReviewDialog
          open
          onOpenChange={(open) => !open && setReview(null)}
          action={review.action}
          subject={review.question.questionText}
          onSubmit={(note) => submitReview(review.question, review.action, note)}
        />
      )}

      <ConfirmDialog
        open={toArchive !== null}
        onOpenChange={(open) => !open && setToArchive(null)}
        title="Archive this question?"
        description="It disappears from the bank. Exams that already use it keep working, and student answers stay."
        confirmLabel="Archive"
        destructive
        onConfirm={async () => {
          if (toArchive) await archive(toArchive);
        }}
      />
    </>
  );
}
