'use client';

import * as React from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Flag, LayoutGrid } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { PageHeader } from '@/components/app/page-header';
import { DetailList, Panel } from '@/components/app/panel';
import { StatusBadge } from '@/components/app/status-badge';
import { AttemptTopBar } from '@/components/student/exam/attempt-top-bar';
import { QuestionPalette, paletteCounts } from '@/components/student/exam/question-palette';
import {
  clearStoredAttempt,
  readStoredAttempt,
  useAttemptAutosave,
} from '@/components/student/exam/use-attempt-autosave';
import { hasAnswer, toOptionList, type AttemptData, type AttemptQuestion } from '@/components/student/exam/types';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { getUserFriendlyErrorMessage, normalizeToAppError } from '@/lib/error-handler';
import { formatPercent, formatScore } from '@/lib/format';
import { cn } from '@/lib/utils';

type SubmitResult = {
  status?: string;
  score?: number | null;
  totalMarks?: number | null;
  percentage?: number | null;
  violationCount?: number | null;
};

const EASE = [0.16, 1, 0.3, 1] as const;
const OPTION_KEYS = 'abcdefghij';

/** Turns the exam engine's refusals into copy a student can act on. */
function describeLoadError(error: unknown): { title: string; body: string; retry: boolean; submitted: boolean } {
  const appError = normalizeToAppError(error, { action: 'load' });
  const message = String(appError.message || '');
  const lower = message.toLowerCase();

  if (appError.kind === 'network' || appError.kind === 'timeout') {
    return {
      title: 'Can’t reach the exam server',
      body: 'Check your connection and try again. Nothing you have already answered is lost.',
      retry: true,
      submitted: false,
    };
  }
  if (lower.includes('already submitted')) {
    return {
      title: 'You have already submitted this exam',
      body: 'An attempt can only be sat once. Your result appears here when your teacher publishes it.',
      retry: false,
      submitted: true,
    };
  }
  if (lower.includes('not opened')) {
    return {
      title: 'This exam hasn’t opened yet',
      body: 'Come back when it opens. The exams list shows the time it starts.',
      retry: false,
      submitted: false,
    };
  }
  if (lower.includes('window has closed')) {
    return {
      title: 'This exam window has closed',
      body: 'The time to sit this exam has passed. Ask your teacher if you think this is wrong.',
      retry: false,
      submitted: false,
    };
  }
  if (lower.includes('not enrolled')) {
    return {
      title: 'This exam is for another class',
      body: 'You are not in the class this exam was set for. Ask your teacher to check your class.',
      retry: false,
      submitted: false,
    };
  }
  if (appError.status === 404) {
    return {
      title: 'This exam isn’t available',
      body: 'It may have been unpublished or removed. It will reappear here if your teacher publishes it again.',
      retry: false,
      submitted: false,
    };
  }
  return {
    title: 'This exam didn’t open',
    body: message && appError.status && appError.status < 500 ? message : getUserFriendlyErrorMessage(error, { action: 'load' }),
    retry: true,
    submitted: false,
  };
}

export function ExamAttemptRunner({ examId }: { examId: string }) {
  const reduceMotion = useReducedMotion();

  const [data, setData] = React.useState<AttemptData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<unknown>(null);

  const [answers, setAnswers] = React.useState<Record<string, unknown>>({});
  const [flags, setFlags] = React.useState<Record<string, boolean>>({});
  const [index, setIndex] = React.useState(0);

  const [deadline, setDeadline] = React.useState<number | null>(null);
  const [tick, setTick] = React.useState(() => Date.now());

  const [violations, setViolations] = React.useState(0);
  const [violationNotice, setViolationNotice] = React.useState(false);
  const [closedNotice, setClosedNotice] = React.useState<string | null>(null);

  const [paletteOpen, setPaletteOpen] = React.useState(false);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [result, setResult] = React.useState<SubmitResult | null>(null);
  const [autoSubmitted, setAutoSubmitted] = React.useState(false);

  const submittingRef = React.useRef(false);
  const textTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  // The answer being typed right now, held until its debounce fires or something
  // (navigation, submit) needs it written immediately.
  const pendingText = React.useRef<{ questionId: string; value: string; marked: boolean } | null>(null);

  const onRejected = React.useCallback((error: unknown) => {
    const message = String(normalizeToAppError(error).message || '').toLowerCase();
    setClosedNotice(
      message.includes('already submitted')
        ? 'This attempt was already submitted, so new answers are no longer saved.'
        : 'The exam server stopped accepting answers for this attempt. Submit now to be sure your work is recorded.'
    );
  }, []);

  const autosave = useAttemptAutosave(data?.attemptId ?? null, { onRejected });
  const { save, syncTime, flushNow, hydrate, stop } = autosave;

  /* ---------------------------------------------------------------- load */

  const load = React.useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const attempt = await api.post<AttemptData>(`/api/exams/${encodeURIComponent(examId)}/attempt`);
      const serverAnswers: Record<string, unknown> = {};
      const serverFlags: Record<string, boolean> = {};
      for (const q of attempt.questions ?? []) {
        if (q.selectedAnswer !== null && q.selectedAnswer !== undefined) serverAnswers[q.questionId] = q.selectedAnswer;
        if (q.markedForReview) serverFlags[q.questionId] = true;
      }

      // Answers written on this device but never confirmed win over the server copy.
      const stored = readStoredAttempt(attempt.attemptId);
      const pending = stored?.pending ?? {};
      const merged = { ...serverAnswers };
      const mergedFlags = { ...serverFlags };
      for (const [questionId, patch] of Object.entries(pending)) {
        merged[questionId] = patch.selectedAnswer;
        mergedFlags[questionId] = patch.markedForReview;
      }

      setData(attempt);
      setAnswers(merged);
      setFlags(mergedFlags);
      setDeadline(Date.now() + Math.max(0, attempt.timeRemainingSeconds) * 1000);
      // Jump to the first unanswered question so a resumed attempt picks up where it left off.
      const firstUnanswered = (attempt.questions ?? []).findIndex((q) => !hasAnswer(merged[q.questionId]));
      setIndex(firstUnanswered > 0 ? firstUnanswered : 0);
      hydrate(merged, mergedFlags, pending);
    } catch (error) {
      setLoadError(error);
    } finally {
      setLoading(false);
    }
  }, [examId, hydrate]);

  React.useEffect(() => {
    void load();
  }, [load]);

  /* --------------------------------------------------------------- clock */

  const questions = React.useMemo(() => data?.questions ?? [], [data]);
  const totalSeconds = (data?.exam.durationMinutes ?? 0) * 60;
  const secondsLeft = deadline === null ? 0 : Math.max(0, Math.round((deadline - tick) / 1000));
  const finished = result !== null;
  const timeUp = deadline !== null && secondsLeft <= 0;

  const commit = React.useCallback(
    (questionId: string, value: unknown, marked: boolean) => {
      if (pendingText.current?.questionId === questionId) pendingText.current = null;
      save(questionId, { selectedAnswer: value, markedForReview: marked });
    },
    [save]
  );

  /** Write a half-typed answer before anything that could drop it. */
  const commitPendingText = React.useCallback(() => {
    if (textTimer.current) {
      clearTimeout(textTimer.current);
      textTimer.current = null;
    }
    const pending = pendingText.current;
    if (!pending) return;
    pendingText.current = null;
    save(pending.questionId, { selectedAnswer: pending.value, markedForReview: pending.marked });
  }, [save]);

  const submitAttempt = React.useCallback(
    async (auto: boolean) => {
      if (!data || submittingRef.current) return;
      submittingRef.current = true;
      commitPendingText();
      try {
        await flushNow();
        const submitted = await api.post<SubmitResult>(
          `/api/exams/attempts/${encodeURIComponent(data.attemptId)}/submit`,
          { autoSubmitted: auto }
        );
        stop();
        clearStoredAttempt(data.attemptId);
        setAutoSubmitted(auto);
        setResult(submitted ?? {});
        setConfirmOpen(false);
        if (!auto) toast.success('Exam submitted');
      } catch (error) {
        toast.error(getUserFriendlyErrorMessage(error, { action: 'submit' }));
        submittingRef.current = false;
        throw error;
      }
    },
    [data, flushNow, stop, commitPendingText]
  );

  React.useEffect(() => {
    if (!data || finished) return;
    const id = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, [data, finished]);

  // At zero the attempt submits itself, and keeps trying if the network is down.
  React.useEffect(() => {
    if (!data || finished || !timeUp) return;
    let cancelled = false;
    const attempt = () => {
      if (!cancelled) void submitAttempt(true).catch(() => {});
    };
    attempt();
    const id = setInterval(attempt, 5000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [data, finished, timeUp, submitAttempt]);

  // Keep the server's copy of the clock roughly current for teachers watching the attempt.
  React.useEffect(() => {
    if (!data || finished) return;
    const id = setInterval(() => {
      if (deadline !== null) syncTime(Math.max(0, Math.round((deadline - Date.now()) / 1000)));
    }, 30000);
    return () => clearInterval(id);
  }, [data, finished, deadline, syncTime]);

  /* ----------------------------------------------------------- answering */

  const current: AttemptQuestion | undefined = questions[index];
  // A true/false question authored without options still needs two choices, not a text box.
  const options = React.useMemo(
    () =>
      current ? toOptionList(current.options) ?? (current.type === 'true_false' ? ['True', 'False'] : null) : null,
    [current]
  );


  const chooseOption = React.useCallback(
    (value: string) => {
      if (!current || finished) return;
      setAnswers((prev) => ({ ...prev, [current.questionId]: value }));
      commit(current.questionId, value, !!flags[current.questionId]);
    },
    [current, finished, commit, flags]
  );

  const typeAnswer = React.useCallback(
    (value: string) => {
      if (!current || finished) return;
      const questionId = current.questionId;
      const marked = !!flags[questionId];
      setAnswers((prev) => ({ ...prev, [questionId]: value }));
      pendingText.current = { questionId, value, marked };
      if (textTimer.current) clearTimeout(textTimer.current);
      // Typed answers settle before they are sent, so one answer is one write.
      textTimer.current = setTimeout(() => commit(questionId, value, marked), 800);
    },
    [current, finished, commit, flags]
  );

  const toggleFlag = React.useCallback(() => {
    if (!current || finished) return;
    const next = !flags[current.questionId];
    setFlags((prev) => ({ ...prev, [current.questionId]: next }));
    commit(current.questionId, answers[current.questionId] ?? null, next);
  }, [current, finished, flags, answers, commit]);

  const go = React.useCallback(
    (nextIndex: number) => {
      setIndex((prev) => {
        const clamped = Math.max(0, Math.min(questions.length - 1, nextIndex));
        return clamped === prev ? prev : clamped;
      });
    },
    [questions.length]
  );

  /* ------------------------------------------------------------ keyboard */

  React.useEffect(() => {
    if (!data || finished) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      if (confirmOpen || paletteOpen) return;

      if (event.key === 'ArrowRight') {
        event.preventDefault();
        go(index + 1);
        return;
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        go(index - 1);
        return;
      }
      if (!options) return;
      const key = event.key.toLowerCase();
      const byNumber = /^[1-9]$/.test(key) ? Number(key) - 1 : -1;
      const byLetter = OPTION_KEYS.indexOf(key);
      const optionIndex = byNumber >= 0 ? byNumber : byLetter;
      if (optionIndex >= 0 && optionIndex < options.length) {
        event.preventDefault();
        chooseOption(options[optionIndex]);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [data, finished, confirmOpen, paletteOpen, index, options, go, chooseOption]);

  /* ----------------------------------------------------------- integrity */

  React.useEffect(() => {
    if (!data || finished) return;
    function onVisibility() {
      if (!document.hidden || !data) return;
      setViolations((prev) => prev + 1);
      setViolationNotice(true);
      void api
        .post(`/api/exams/attempts/${encodeURIComponent(data.attemptId)}/violation`)
        .catch(() => {
          // Recording is best effort; it must never interrupt the attempt.
        });
    }
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [data, finished]);

  // Warn only when something on this device has not reached the server yet.
  React.useEffect(() => {
    if (!data || finished) return;
    function onBeforeUnload(event: BeforeUnloadEvent) {
      if (autosave.state.pending === 0) return;
      event.preventDefault();
      event.returnValue = '';
    }
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [data, finished, autosave.state.pending]);

  React.useEffect(() => () => {
    if (textTimer.current) clearTimeout(textTimer.current);
  }, []);

  /* -------------------------------------------------------------- states */

  if (loading) return <AttemptSkeleton />;

  if (loadError && !data) {
    const described = describeLoadError(loadError);
    return (
      <>
        <PageHeader title={described.title} back={{ href: '/studentdashboard/exams', label: 'Exams' }} />
        <Panel>
          <p className="text-sm text-muted-foreground">{described.body}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {described.retry && (
              <Button onClick={() => void load()}>Try again</Button>
            )}
            {described.submitted && (
              <Button asChild variant={described.retry ? 'outline' : 'default'}>
                <Link href="/studentdashboard/results">View results</Link>
              </Button>
            )}
            <Button asChild variant="outline">
              <Link href="/studentdashboard/exams">Back to exams</Link>
            </Button>
          </div>
        </Panel>
      </>
    );
  }

  if (!data) return null;

  const counts = paletteCounts(questions, answers, flags);

  if (finished) {
    const graded = result?.status === 'evaluated' && result?.score !== null && result?.score !== undefined;
    return (
      <>
        <PageHeader
          title={autoSubmitted ? 'Time is up: submitted' : 'Exam submitted'}
          description={data.exam.title}
          back={{ href: '/studentdashboard/exams', label: 'Exams' }}
        />
        <Panel className="max-w-xl">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={result?.status ?? 'submitted'} />
              {violations > 0 && (
                <span className="text-xs text-muted-foreground">
                  {violations === 1 ? '1 tab switch recorded' : `${violations} tab switches recorded`}
                </span>
              )}
            </div>
            <p className="text-sm text-muted-foreground">
              {autoSubmitted
                ? 'The clock reached zero, so your answers were submitted for you. Everything you had answered was saved.'
                : 'Your answers are in. You can close this page.'}
            </p>
            {graded ? (
              <DetailList
                items={[
                  { label: 'Score', value: <span className="tabular">{formatScore(result?.score ?? null, result?.totalMarks ?? null)}</span> },
                  { label: 'Percentage', value: <span className="tabular">{formatPercent(result?.percentage ?? null)}</span> },
                ]}
              />
            ) : (
              <p className="text-sm text-muted-foreground">
                Some questions in this exam are marked by a teacher, so your score appears once marking is done.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button asChild>
                <Link href="/studentdashboard/results">View results</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/studentdashboard/exams">Back to exams</Link>
              </Button>
            </div>
          </div>
        </Panel>
      </>
    );
  }

  const marked = current ? !!flags[current.questionId] : false;
  const answerValue = current ? answers[current.questionId] : undefined;

  const submitButton = (
    <Button onClick={() => setConfirmOpen(true)} className="h-11 w-full md:h-8 md:w-auto">
      Submit exam
    </Button>
  );

  return (
    <>
      <AttemptTopBar
        title={data.exam.title}
        subtitle={`Question ${index + 1} of ${questions.length} · ${counts.answered} answered`}
        secondsLeft={secondsLeft}
        totalSeconds={totalSeconds || secondsLeft || 1}
        saveState={autosave.state}
        now={tick}
        actions={
          <Button onClick={() => setConfirmOpen(true)} size="sm" className="hidden shrink-0 md:inline-flex">
            Submit
          </Button>
        }
      />

      <div className="mt-5 space-y-4">
        {timeUp && (
          <p role="alert" className="rounded-lg border border-warning/30 bg-warning/5 px-3 py-2.5 text-sm text-warning">
            Time is up. Your answers are being submitted — stay on this page until it finishes.
          </p>
        )}
        {closedNotice && (
          <p role="alert" className="rounded-lg border border-warning/30 bg-warning/5 px-3 py-2.5 text-sm text-warning">
            {closedNotice}
          </p>
        )}
        {violationNotice && (
          <div role="status" className="flex items-start justify-between gap-3 rounded-lg border px-3 py-2.5">
            <p className="text-sm text-muted-foreground">
              You left this tab, and that is recorded with your attempt ({violations}{' '}
              {violations === 1 ? 'time' : 'times'}). Staying on this page keeps your attempt clean.
            </p>
            <Button variant="ghost" size="sm" onClick={() => setViolationNotice(false)} className="shrink-0">
              Got it
            </Button>
          </div>
        )}

        {questions.length === 0 ? (
          <Panel>
            <p className="text-sm text-muted-foreground">
              This exam has no questions yet. Tell your teacher before the window closes.
            </p>
            <Button asChild variant="outline" className="mt-4">
              <Link href="/studentdashboard/exams">Back to exams</Link>
            </Button>
          </Panel>
        ) : (
          <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_216px] md:gap-6">
            <div className="min-w-0 space-y-4">
              <Panel>
                <motion.div
                  key={current?.questionId ?? index}
                  initial={reduceMotion ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18, ease: EASE }}
                  className="space-y-5"
                >
                  <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                    <span>
                      Question {index + 1} of {questions.length}
                    </span>
                    <span className="flex items-center gap-2">
                      {marked && <span className="text-warning">Marked for review</span>}
                      <span className="tabular">
                        {current?.marks} {current?.marks === 1 ? 'mark' : 'marks'}
                      </span>
                    </span>
                  </div>

                  <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{current?.questionText}</p>

                  {options ? (
                    <div className="space-y-2" role="radiogroup" aria-label="Answer options">
                      {options.map((option, i) => {
                        const selected = answerValue === option;
                        return (
                          <button
                            key={`${option}-${i}`}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() => chooseOption(option)}
                            className={cn(
                              'flex min-h-11 w-full items-center gap-3 rounded-lg border px-3.5 py-2.5 text-left text-sm outline-none transition-colors',
                              selected ? 'border-foreground/60 bg-accent' : 'hover:bg-accent/50',
                              'focus-visible:ring-2 focus-visible:ring-ring'
                            )}
                          >
                            <span
                              className={cn(
                                'flex size-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-medium',
                                selected ? 'border-foreground bg-foreground text-background' : 'text-muted-foreground'
                              )}
                            >
                              {String.fromCharCode(65 + i)}
                            </span>
                            <span className="min-w-0">{option}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <Textarea
                        value={typeof answerValue === 'string' ? answerValue : ''}
                        onChange={(event) => typeAnswer(event.target.value)}
                        onBlur={(event) => {
                          if (textTimer.current) clearTimeout(textTimer.current);
                          if (current) commit(current.questionId, event.target.value, marked);
                        }}
                        rows={7}
                        placeholder="Type your answer"
                        aria-label="Your answer"
                      />
                      <p className="text-xs text-muted-foreground">
                        A teacher marks this answer, so it is saved as written.
                      </p>
                    </div>
                  )}
                </motion.div>
              </Panel>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  onClick={() => go(index - 1)}
                  disabled={index === 0}
                  className="h-11 flex-1 sm:flex-none"
                >
                  <ChevronLeft />
                  Previous
                </Button>
                <Button
                  variant="outline"
                  onClick={() => go(index + 1)}
                  disabled={index >= questions.length - 1}
                  className="h-11 flex-1 sm:flex-none"
                >
                  Next
                  <ChevronRight />
                </Button>
                <Button
                  variant={marked ? 'secondary' : 'outline'}
                  onClick={toggleFlag}
                  className="h-11 w-full sm:ml-auto sm:w-auto"
                >
                  <Flag className={marked ? 'text-warning' : undefined} />
                  {marked ? 'Unmark for review' : 'Mark for review'}
                </Button>
              </div>

              <div className="flex flex-col gap-2 md:hidden">
                <Sheet open={paletteOpen} onOpenChange={setPaletteOpen}>
                  <SheetTrigger asChild>
                    <Button variant="outline" className="h-11 w-full">
                      <LayoutGrid />
                      All questions ({counts.answered}/{questions.length})
                    </Button>
                  </SheetTrigger>
                  <SheetContent side="bottom" className="max-h-[80vh] overflow-y-auto">
                    <SheetHeader>
                      <SheetTitle>Questions</SheetTitle>
                      <SheetDescription>Pick a question to jump to it.</SheetDescription>
                    </SheetHeader>
                    <div className="px-4 pb-6">
                      <QuestionPalette
                        questions={questions}
                        answers={answers}
                        flags={flags}
                        currentIndex={index}
                        big
                        onSelect={(next) => {
                          go(next);
                          setPaletteOpen(false);
                        }}
                      />
                    </div>
                  </SheetContent>
                </Sheet>
                {submitButton}
              </div>
            </div>

            <aside className="hidden md:block">
              <Panel className="sticky top-32">
                <QuestionPalette
                  questions={questions}
                  answers={answers}
                  flags={flags}
                  currentIndex={index}
                  onSelect={go}
                />
                <p className="mt-4 border-t pt-3 text-[11px] leading-relaxed text-muted-foreground">
                  Keys: number or letter picks an option, arrow keys move between questions.
                </p>
              </Panel>
            </aside>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Submit this exam?"
        description={`${counts.answered} answered, ${counts.unanswered} not answered, ${counts.flagged} marked for review. You can't change your answers after submitting.`}
        confirmLabel="Submit exam"
        cancelLabel="Keep working"
        onConfirm={() => submitAttempt(false)}
      />
    </>
  );
}

function AttemptSkeleton() {
  return (
    <div aria-busy="true" aria-label="Opening exam" className="space-y-5">
      <div className="-mx-4 space-y-2 px-4 pb-3 md:-mx-6 md:px-6 lg:-mx-8 lg:px-8">
        <div className="flex items-center justify-between gap-4">
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-5 w-16" />
        </div>
        <Skeleton className="h-px w-full rounded-none" />
      </div>
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_216px] md:gap-6">
        <div className="space-y-4">
          <div className="space-y-5 rounded-xl border bg-card p-4 md:p-5">
            <Skeleton className="h-3 w-32" />
            <div className="space-y-2">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-4/5" />
            </div>
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-11 w-full rounded-lg" />
              ))}
            </div>
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-11 w-28 rounded-lg" />
            <Skeleton className="h-11 w-28 rounded-lg" />
          </div>
        </div>
        <div className="hidden md:block">
          <div className="space-y-3 rounded-xl border bg-card p-4 md:p-5">
            <Skeleton className="h-3 w-24" />
            <div className="grid grid-cols-5 gap-1.5">
              {Array.from({ length: 20 }).map((_, i) => (
                <Skeleton key={i} className="h-8 rounded-md" />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
