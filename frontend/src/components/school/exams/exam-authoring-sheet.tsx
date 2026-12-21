'use client';

import * as React from 'react';
import { ChevronDown, ChevronUp, GripVertical, Plus, Search, X } from 'lucide-react';
import { Reorder, useDragControls } from 'motion/react';
import { toast } from 'sonner';
import { EXAM_TYPES, totalMarks, type ClassLite, type Exam, type ExamDetail } from '@/components/school/exams/exam-model';
import {
  QuestionFormFields,
  emptyQuestionForm,
  questionFormToPayload,
  validateQuestionForm,
  type QuestionFormValue,
} from '@/components/school/question-bank/question-form';
import {
  DIFFICULTIES,
  QUESTION_TYPES,
  type Question,
  difficultyLabel,
  questionTypeLabel,
  questionsPath,
} from '@/components/school/question-bank/question-model';
import { StatusBadge } from '@/components/app/status-badge';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { getUserFriendlyErrorMessage } from '@/lib/error-handler';

const ALL = '__all__';

type Picked = { question: Question; marks: number };

type DetailsForm = {
  title: string;
  classId: string;
  examType: string;
  subject: string;
  durationMinutes: string;
  passingPercentage: string;
  description: string;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
};

function emptyDetails(classId: string): DetailsForm {
  return {
    title: '',
    classId,
    examType: 'quiz',
    subject: '',
    durationMinutes: '30',
    passingPercentage: '40',
    description: '',
    shuffleQuestions: false,
    shuffleOptions: false,
  };
}

/**
 * Writes an exam in two steps: the details, then the questions.
 *
 * Pass `exam` to edit an existing one instead of creating a new one. The class an
 * exam belongs to is fixed once it exists, so it is shown but not editable. Once a
 * student has attempted the exam the backend refuses to change its questions, marks
 * or duration (`EXAM_HAS_ATTEMPTS`), so with `attemptCount > 0` the question step is
 * not offered at all and duration is read-only.
 */
export function ExamAuthoringSheet({
  open,
  onOpenChange,
  classes,
  onCreated,
  exam,
  attemptCount = 0,
  isPrincipal = false,
  onUpdated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  classes: ClassLite[];
  onCreated?: (exam: Exam) => void;
  /** The exam being edited, with its questions. Omit to create a new one. */
  exam?: ExamDetail | null;
  attemptCount?: number;
  isPrincipal?: boolean;
  onUpdated?: (exam: ExamDetail) => void;
}) {
  const editing = !!exam;
  const questionsLocked = editing && attemptCount > 0;
  const [step, setStep] = React.useState<'details' | 'questions'>('details');
  const [form, setForm] = React.useState<DetailsForm>(() => emptyDetails(classes[0]?.id ?? ''));
  const [picked, setPicked] = React.useState<Picked[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const [bank, setBank] = React.useState<Question[]>([]);
  const [bankLoading, setBankLoading] = React.useState(false);
  const [bankError, setBankError] = React.useState<unknown>(null);
  const [search, setSearch] = React.useState('');
  const [typeFilter, setTypeFilter] = React.useState(ALL);
  const [difficultyFilter, setDifficultyFilter] = React.useState(ALL);

  const [writing, setWriting] = React.useState(false);
  const [draftQuestion, setDraftQuestion] = React.useState<QuestionFormValue>(() => emptyQuestionForm());
  const [savingQuestion, setSavingQuestion] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setStep('details');
    if (exam) {
      setForm({
        title: exam.title,
        classId: exam.Class?.id ?? '',
        examType: exam.examType,
        subject: exam.subject ?? '',
        durationMinutes: String(exam.durationMinutes),
        passingPercentage: exam.passingPercentage == null ? '' : String(exam.passingPercentage),
        description: exam.description ?? '',
        shuffleQuestions: !!exam.shuffleQuestions,
        shuffleOptions: !!exam.shuffleOptions,
      });
      setPicked(exam.examQuestions.map((eq) => ({ question: eq.Question, marks: eq.marks })));
    } else {
      setForm(emptyDetails(classes[0]?.id ?? ''));
      setPicked([]);
    }
    setError(null);
    setWriting(false);
    setSearch('');
    setTypeFilter(ALL);
    setDifficultyFilter(ALL);
  }, [open, classes, exam]);

  const loadBank = React.useCallback(async () => {
    setBankLoading(true);
    setBankError(null);
    try {
      const rows = await api.get<Question[]>(
        questionsPath(
          {
            search,
            type: typeFilter === ALL ? undefined : typeFilter,
            difficulty: difficultyFilter === ALL ? undefined : difficultyFilter,
          },
          1,
          100
        )
      );
      setBank(Array.isArray(rows) ? rows : []);
    } catch (err) {
      setBankError(err);
    } finally {
      setBankLoading(false);
    }
  }, [search, typeFilter, difficultyFilter]);

  React.useEffect(() => {
    if (!open || step !== 'questions') return;
    const t = window.setTimeout(() => void loadBank(), 200);
    return () => window.clearTimeout(t);
  }, [open, step, loadBank]);

  const pickedIds = React.useMemo(() => new Set(picked.map((p) => p.question.id)), [picked]);
  const marks = totalMarks(picked);

  function goToQuestions() {
    if (!form.title.trim()) return setError('Give the exam a title students will recognise.');
    if (!form.classId) return setError('Choose the class sitting this exam.');
    const duration = Number(form.durationMinutes);
    if (!Number.isFinite(duration) || duration < 1) return setError('Set how long the exam runs, in minutes.');
    const passing = form.passingPercentage.trim() === '' ? null : Number(form.passingPercentage);
    if (passing !== null && (!Number.isFinite(passing) || passing < 0 || passing > 100))
      return setError('The pass mark is a percentage between 0 and 100.');
    setError(null);
    setStep('questions');
  }

  function addQuestion(question: Question) {
    setPicked((prev) => (prev.some((p) => p.question.id === question.id) ? prev : [...prev, { question, marks: 1 }]));
  }

  function move(index: number, delta: number) {
    setPicked((prev) => {
      const next = [...prev];
      const target = index + delta;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target]!, next[index]!];
      return next;
    });
  }

  async function saveInlineQuestion() {
    const problem = validateQuestionForm(draftQuestion);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setSavingQuestion(true);
    try {
      const created = await api.post<Question>('/api/questions', {
        ...questionFormToPayload(draftQuestion),
        subject: draftQuestion.subject.trim() || form.subject.trim(),
      });
      addQuestion(created);
      setDraftQuestion(emptyQuestionForm({ subject: draftQuestion.subject, type: draftQuestion.type }));
      setWriting(false);
      toast.success('Question saved to the bank and added');
      void loadBank();
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: 'create' }));
    } finally {
      setSavingQuestion(false);
    }
  }

  async function createExam() {
    if (picked.length === 0) {
      setError('Add at least one question. An exam cannot be published without one.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const created = await api.post<Exam>('/api/exams', {
        title: form.title.trim(),
        description: form.description.trim() || undefined,
        classId: form.classId,
        examType: form.examType,
        subject: form.subject.trim() || undefined,
        durationMinutes: Number(form.durationMinutes),
        passingPercentage: form.passingPercentage.trim() === '' ? undefined : Number(form.passingPercentage),
        shuffleQuestions: form.shuffleQuestions,
        shuffleOptions: form.shuffleOptions,
        questionIds: picked.map((p) => ({ questionId: p.question.id, marks: p.marks })),
      });
      toast.success('Exam saved as a draft');
      onCreated?.(created);
      onOpenChange(false);
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: 'create' }));
    } finally {
      setSaving(false);
    }
  }

  async function saveChanges() {
    if (!exam) return;
    if (!questionsLocked && picked.length === 0) {
      setError('An exam needs at least one question. Add one, or cancel to leave it as it is.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const updated = await api.patch<ExamDetail>(`/api/exams/${exam.id}`, {
        title: form.title.trim(),
        description: form.description.trim() || null,
        examType: form.examType,
        subject: form.subject.trim() || null,
        passingPercentage: form.passingPercentage.trim() === '' ? null : Number(form.passingPercentage),
        shuffleQuestions: form.shuffleQuestions,
        shuffleOptions: form.shuffleOptions,
        // Duration and the question set are left out once the exam has attempts: the
        // server refuses to change them, and nothing on screen offered to.
        ...(questionsLocked
          ? {}
          : {
              durationMinutes: Number(form.durationMinutes),
              questionIds: picked.map((p) => ({ questionId: p.question.id, marks: p.marks })),
            }),
      });
      toast.success('Exam updated');
      onUpdated?.(updated);
      onOpenChange(false);
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: 'update' }));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <SheetContent className="w-full gap-0 sm:max-w-2xl!">
        <SheetHeader className="border-b p-4 md:p-5">
          <SheetTitle>{editing ? 'Edit exam' : 'New exam'}</SheetTitle>
          <SheetDescription>
            {questionsLocked
              ? 'What the exam is. Its questions, marks and duration are fixed because students have already sat it.'
              : step === 'details'
                ? 'Step 1 of 2 — what the exam is and how long it runs.'
                : 'Step 2 of 2 — the questions, in the order students see them.'}
          </SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto p-4 md:p-5">
          {step === 'details' ? (
            <FieldGroup className="gap-4">
              <Field>
                <FieldLabel htmlFor="exam-title">Title</FieldLabel>
                <Input
                  id="exam-title"
                  autoFocus
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Algebra unit test"
                />
              </Field>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="exam-class">Class</FieldLabel>
                  <Select
                    value={form.classId}
                    onValueChange={(v) => setForm({ ...form, classId: v })}
                    disabled={editing}
                  >
                    <SelectTrigger id="exam-class" className="w-full">
                      <SelectValue placeholder="Choose a class" />
                    </SelectTrigger>
                    <SelectContent>
                      {classes.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {editing ? (
                    <FieldDescription>An exam stays with the class it was set for.</FieldDescription>
                  ) : (
                    classes.length === 0 && (
                      <FieldDescription>You are not assigned to a class yet. Ask your principal to add you to one.</FieldDescription>
                    )
                  )}
                </Field>
                <Field>
                  <FieldLabel htmlFor="exam-type">Type</FieldLabel>
                  <Select value={form.examType} onValueChange={(v) => setForm({ ...form, examType: v })}>
                    <SelectTrigger id="exam-type" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {EXAM_TYPES.map((t) => (
                        <SelectItem key={t.value} value={t.value}>
                          {t.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <Field>
                  <FieldLabel htmlFor="exam-subject">Subject (optional)</FieldLabel>
                  <Input
                    id="exam-subject"
                    value={form.subject}
                    onChange={(e) => setForm({ ...form, subject: e.target.value })}
                    placeholder="Mathematics"
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="exam-duration">Duration (minutes)</FieldLabel>
                  <Input
                    id="exam-duration"
                    type="number"
                    min={1}
                    max={1440}
                    disabled={questionsLocked}
                    value={form.durationMinutes}
                    onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })}
                  />
                  {questionsLocked && <FieldDescription>Fixed once the exam has been sat.</FieldDescription>}
                </Field>
                <Field>
                  <FieldLabel htmlFor="exam-passing">Pass mark (%)</FieldLabel>
                  <Input
                    id="exam-passing"
                    type="number"
                    min={0}
                    max={100}
                    value={form.passingPercentage}
                    onChange={(e) => setForm({ ...form, passingPercentage: e.target.value })}
                  />
                </Field>
              </div>

              <Field>
                <FieldLabel htmlFor="exam-instructions">Instructions (optional)</FieldLabel>
                <Textarea
                  id="exam-instructions"
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Calculators are allowed. Attempt every question."
                />
                <FieldDescription>Shown to students before they start.</FieldDescription>
              </Field>

              <div className="divide-y rounded-lg border">
                <label htmlFor="shuffle-questions" className="flex items-center justify-between gap-4 px-3 py-2.5">
                  <span className="text-sm">
                    Shuffle questions
                    <span className="block text-xs text-muted-foreground">Each student gets a different order.</span>
                  </span>
                  <Switch
                    id="shuffle-questions"
                    checked={form.shuffleQuestions}
                    onCheckedChange={(v) => setForm({ ...form, shuffleQuestions: v })}
                  />
                </label>
                <label htmlFor="shuffle-options" className="flex items-center justify-between gap-4 px-3 py-2.5">
                  <span className="text-sm">
                    Shuffle options
                    <span className="block text-xs text-muted-foreground">Choices appear in a different order per student.</span>
                  </span>
                  <Switch
                    id="shuffle-options"
                    checked={form.shuffleOptions}
                    onCheckedChange={(v) => setForm({ ...form, shuffleOptions: v })}
                  />
                </label>
              </div>
            </FieldGroup>
          ) : (
            <div className="space-y-6">
              {editing && !isPrincipal && exam?.reviewStatus === 'approved' && (
                <p className="rounded-lg border px-3 py-2.5 text-sm text-muted-foreground">
                  This exam is approved. Changing the questions sends it back to your principal for
                  approval before it can be published.
                </p>
              )}
              <section className="space-y-2">
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="text-sm font-medium">Questions on this exam</h3>
                  <p className="text-xs text-muted-foreground tabular">
                    {picked.length} selected · {marks} marks
                  </p>
                </div>
                {picked.length === 0 ? (
                  <p className="rounded-lg border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">
                    Nothing added yet. Pick questions from the bank below, or write one.
                  </p>
                ) : (
                  <Reorder.Group axis="y" values={picked} onReorder={setPicked} className="divide-y rounded-lg border">
                    {picked.map((item, index) => (
                      <PickedRow
                        key={item.question.id}
                        item={item}
                        index={index}
                        total={picked.length}
                        onMarks={(value) =>
                          setPicked((prev) => prev.map((p) => (p.question.id === item.question.id ? { ...p, marks: value } : p)))
                        }
                        onRemove={() => setPicked((prev) => prev.filter((p) => p.question.id !== item.question.id))}
                        onMove={(delta) => move(index, delta)}
                      />
                    ))}
                  </Reorder.Group>
                )}
              </section>

              <section className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-medium">From the question bank</h3>
                  <Button type="button" variant="outline" size="sm" onClick={() => setWriting((w) => !w)}>
                    {writing ? <X /> : <Plus />}
                    {writing ? 'Cancel' : 'Write a question'}
                  </Button>
                </div>

                {writing && (
                  <div className="space-y-4 rounded-lg border p-3">
                    <QuestionFormFields
                      value={draftQuestion}
                      onChange={setDraftQuestion}
                      idPrefix="inline-question"
                      compact
                      subjectOptions={form.subject.trim() ? [form.subject.trim()] : []}
                    />
                    <div className="flex justify-end">
                      <Button type="button" size="sm" onClick={() => void saveInlineQuestion()} disabled={savingQuestion}>
                        {savingQuestion && <Spinner />}
                        Save and add
                      </Button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search the bank"
                      aria-label="Search the question bank"
                      className="h-8 pl-8"
                    />
                  </div>
                  <Select value={typeFilter} onValueChange={setTypeFilter}>
                    <SelectTrigger size="sm" className="w-36" aria-label="Filter by type">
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
                  <Select value={difficultyFilter} onValueChange={setDifficultyFilter}>
                    <SelectTrigger size="sm" className="w-32" aria-label="Filter by difficulty">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL}>Any level</SelectItem>
                      {DIFFICULTIES.map((d) => (
                        <SelectItem key={d} value={d}>
                          {difficultyLabel(d)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="max-h-72 divide-y overflow-y-auto rounded-lg border">
                  {bankLoading ? (
                    <p className="px-3 py-6 text-center text-sm text-muted-foreground">Loading the bank…</p>
                  ) : bankError ? (
                    <div className="px-3 py-6 text-center">
                      <p className="text-sm text-destructive">{getUserFriendlyErrorMessage(bankError, { action: 'load' })}</p>
                      <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={() => void loadBank()}>
                        Try again
                      </Button>
                    </div>
                  ) : bank.length === 0 ? (
                    <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                      No questions match. Write one above, or widen the filters.
                    </p>
                  ) : (
                    bank.map((q) => {
                      const added = pickedIds.has(q.id);
                      return (
                        <div key={q.id} className="flex items-start gap-3 px-3 py-2.5">
                          <div className="min-w-0 flex-1">
                            <p className="line-clamp-2 text-sm">{q.questionText}</p>
                            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                              <span>{q.subject}</span>
                              <span aria-hidden="true">·</span>
                              <span>{questionTypeLabel(q.type)}</span>
                              <span aria-hidden="true">·</span>
                              <span>{difficultyLabel(q.difficulty)}</span>
                              {q.reviewStatus !== 'approved' && (
                                <StatusBadge status={q.reviewStatus} className="ml-1">
                                  {q.reviewStatus === 'pending' ? 'Awaiting approval' : 'Sent back'}
                                </StatusBadge>
                              )}
                            </p>
                          </div>
                          <Button
                            type="button"
                            variant={added ? 'ghost' : 'outline'}
                            size="sm"
                            disabled={added}
                            onClick={() => addQuestion(q)}
                          >
                            {added ? 'Added' : 'Add'}
                          </Button>
                        </div>
                      );
                    })
                  )}
                </div>
              </section>
            </div>
          )}

          {error && (
            <p role="alert" className="mt-4 text-sm text-destructive">
              {error}
            </p>
          )}
        </div>

        <SheetFooter className="flex-row items-center justify-between gap-2 border-t p-4 md:p-5">
          {step === 'questions' ? (
            <Button type="button" variant="ghost" onClick={() => setStep('details')} disabled={saving}>
              Back
            </Button>
          ) : (
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>
              Cancel
            </Button>
          )}
          {step === 'details' && !questionsLocked ? (
            <Button type="button" onClick={goToQuestions} disabled={classes.length === 0}>
              Next: questions
            </Button>
          ) : editing ? (
            <Button type="button" onClick={() => void saveChanges()} disabled={saving}>
              {saving && <Spinner />}
              Save changes
            </Button>
          ) : (
            <Button type="button" onClick={() => void createExam()} disabled={saving}>
              {saving && <Spinner />}
              Save draft
            </Button>
          )}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

function PickedRow({
  item,
  index,
  total,
  onMarks,
  onRemove,
  onMove,
}: {
  item: Picked;
  index: number;
  total: number;
  onMarks: (marks: number) => void;
  onRemove: () => void;
  onMove: (delta: number) => void;
}) {
  const controls = useDragControls();
  return (
    <Reorder.Item value={item} dragListener={false} dragControls={controls} className="bg-popover">
      {/* Wraps at narrow widths so the marks and reorder controls drop to their own
          line instead of squeezing the question text away. */}
      <div className="flex flex-wrap items-start gap-2 px-3 py-2.5">
        <span
          onPointerDown={(e) => controls.start(e)}
          className="mt-0.5 shrink-0 cursor-grab touch-none text-muted-foreground active:cursor-grabbing"
          aria-hidden="true"
        >
          <GripVertical className="size-4" />
        </span>
        <span className="mt-0.5 w-5 shrink-0 text-xs text-muted-foreground tabular">{index + 1}</span>
        <div className="min-w-0 flex-1 basis-40">
          <p className="line-clamp-2 text-sm">{item.question.questionText}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {item.question.subject} · {questionTypeLabel(item.question.type)}
          </p>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-1">
          <Input
            type="number"
            min={0}
            max={1000}
            value={item.marks}
            onChange={(e) => onMarks(Math.max(0, Number(e.target.value) || 0))}
            aria-label={`Marks for question ${index + 1}`}
            className="h-7 w-14 px-2 text-center"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Move question ${index + 1} up`}
            disabled={index === 0}
            onClick={() => onMove(-1)}
          >
            <ChevronUp />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Move question ${index + 1} down`}
            disabled={index === total - 1}
            onClick={() => onMove(1)}
          >
            <ChevronDown />
          </Button>
          <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove question ${index + 1}`} onClick={onRemove}>
            <X />
          </Button>
        </div>
      </div>
    </Reorder.Item>
  );
}
