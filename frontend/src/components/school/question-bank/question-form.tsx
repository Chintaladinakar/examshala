'use client';

import * as React from 'react';
import { Plus, X } from 'lucide-react';
import {
  DIFFICULTIES,
  QUESTION_TYPES,
  type Question,
  difficultyLabel,
  optionList,
  questionTypeLabel,
  questionTypeMeta,
} from '@/components/school/question-bank/question-model';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

export type QuestionFormValue = {
  type: string;
  difficulty: string;
  subject: string;
  chapter: string;
  topic: string;
  tags: string;
  questionText: string;
  options: string[];
  correctOptionIndex: number;
  correctAnswer: string;
  explanation: string;
};

export function emptyQuestionForm(overrides: Partial<QuestionFormValue> = {}): QuestionFormValue {
  return {
    type: 'mcq',
    difficulty: 'medium',
    subject: '',
    chapter: '',
    topic: '',
    tags: '',
    questionText: '',
    options: ['', '', '', ''],
    correctOptionIndex: 0,
    correctAnswer: '',
    explanation: '',
    ...overrides,
  };
}

export function questionToForm(q: Question): QuestionFormValue {
  const stored = optionList(q.options);
  const opts = q.type === 'true_false' && stored.length !== 2 ? [...TRUE_FALSE_OPTIONS] : stored;
  const answer = q.correctAnswer;
  const answerString = typeof answer === 'string' ? answer : answer === null || answer === undefined ? '' : String(answer);
  const index = opts.findIndex((o) => o === answerString);
  return {
    type: q.type,
    difficulty: q.difficulty || 'medium',
    subject: q.subject ?? '',
    chapter: q.chapter ?? '',
    topic: q.topic ?? '',
    tags: (q.tags ?? []).join(', '),
    questionText: q.questionText ?? '',
    options: opts.length > 0 ? opts : ['', '', '', ''],
    correctOptionIndex: index >= 0 ? index : 0,
    correctAnswer: index >= 0 ? '' : answerString,
    explanation: q.explanation ?? '',
  };
}

/** The first problem with the form, or null when it is ready to send. */
export function validateQuestionForm(v: QuestionFormValue): string | null {
  if (!v.subject.trim()) return 'Add the subject this question belongs to.';
  if (!v.questionText.trim()) return 'Write the question.';
  const meta = questionTypeMeta(v.type);
  if (meta && !meta.authorable) {
    return `${meta.label} questions can only be imported, not written here. No exam screen can show one yet.`;
  }
  if (meta?.options && v.type !== 'true_false') {
    const filled = v.options.map((o) => o.trim()).filter(Boolean);
    if (filled.length < 2) return 'Give at least two options to choose from.';
    if (!v.options[v.correctOptionIndex]?.trim()) return 'Mark which option is correct.';
  }
  if (v.type === 'numerical') {
    if (!v.correctAnswer.trim()) return 'Enter the numeric answer the exam will mark against.';
    if (Number.isNaN(Number(v.correctAnswer.trim()))) return 'The numeric answer must be a number.';
  }
  return null;
}

/**
 * Request body for POST or PATCH `/api/questions`. Types without choices send
 * an empty `options` array rather than null: the API stores `options` as JSON
 * and a null would be rejected, while leaving stale choices behind would make
 * the attempt screen show the wrong answer form.
 */
export function questionFormToPayload(v: QuestionFormValue): Record<string, unknown> {
  const meta = questionTypeMeta(v.type);
  const isTrueFalse = v.type === 'true_false';
  const options = isTrueFalse ? [...TRUE_FALSE_OPTIONS] : meta?.options ? v.options.map((o) => o.trim()).filter(Boolean) : [];
  const correct = isTrueFalse
    ? (TRUE_FALSE_OPTIONS[v.correctOptionIndex] ?? TRUE_FALSE_OPTIONS[0]!)
    : meta?.options
      ? (v.options[v.correctOptionIndex] ?? '').trim()
      : v.correctAnswer.trim();
  return {
    type: v.type,
    difficulty: v.difficulty,
    subject: v.subject.trim(),
    chapter: v.chapter.trim() || undefined,
    topic: v.topic.trim() || undefined,
    tags: v.tags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean),
    questionText: v.questionText.trim(),
    options,
    correctAnswer: correct,
    explanation: v.explanation.trim() || undefined,
  };
}

const TRUE_FALSE_OPTIONS = ['True', 'False'];

/**
 * The fields of a question, used both by the question bank editor and by the
 * inline writer inside exam authoring.
 */
export function QuestionFormFields({
  value,
  onChange,
  idPrefix = 'question',
  /** Hide chapter, topic, tags and explanation; used in the compact inline writer. */
  compact = false,
  subjectOptions = [],
}: {
  value: QuestionFormValue;
  onChange: (next: QuestionFormValue) => void;
  idPrefix?: string;
  compact?: boolean;
  subjectOptions?: string[];
}) {
  const meta = questionTypeMeta(value.type);
  const usesOptions = !!meta?.options;
  const isTrueFalse = value.type === 'true_false';

  function set(patch: Partial<QuestionFormValue>) {
    onChange({ ...value, ...patch });
  }

  function setType(type: string) {
    if (type === 'true_false') {
      set({ type, options: [...TRUE_FALSE_OPTIONS], correctOptionIndex: Math.min(value.correctOptionIndex, 1) });
      return;
    }
    if (type === 'mcq' && value.type === 'true_false') {
      set({ type, options: ['', '', '', ''], correctOptionIndex: 0 });
      return;
    }
    set({ type });
  }

  function setOption(index: number, text: string) {
    const options = [...value.options];
    options[index] = text;
    set({ options });
  }

  return (
    <FieldGroup className="gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor={`${idPrefix}-type`}>Type</FieldLabel>
          <Select value={value.type} onValueChange={setType}>
            <SelectTrigger id={`${idPrefix}-type`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {QUESTION_TYPES.filter((t) => t.authorable).map((t) => (
                <SelectItem key={t.value} value={t.value}>
                  {t.label}
                </SelectItem>
              ))}
              {!meta?.authorable && meta && (
                <SelectItem value={meta.value} disabled>
                  {meta.label}
                </SelectItem>
              )}
            </SelectContent>
          </Select>
          {meta && !meta.autoScored && (
            <FieldDescription>Answers of this type are marked by a teacher, not by the exam.</FieldDescription>
          )}
        </Field>
        <Field>
          <FieldLabel htmlFor={`${idPrefix}-difficulty`}>Difficulty</FieldLabel>
          <Select value={value.difficulty} onValueChange={(v) => set({ difficulty: v })}>
            <SelectTrigger id={`${idPrefix}-difficulty`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DIFFICULTIES.map((d) => (
                <SelectItem key={d} value={d}>
                  {difficultyLabel(d)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor={`${idPrefix}-subject`}>Subject</FieldLabel>
          <Input
            id={`${idPrefix}-subject`}
            list={subjectOptions.length > 0 ? `${idPrefix}-subject-list` : undefined}
            value={value.subject}
            onChange={(e) => set({ subject: e.target.value })}
            placeholder="Mathematics"
          />
          {subjectOptions.length > 0 && (
            <datalist id={`${idPrefix}-subject-list`}>
              {subjectOptions.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          )}
        </Field>
        {!compact && (
          <Field>
            <FieldLabel htmlFor={`${idPrefix}-chapter`}>Chapter (optional)</FieldLabel>
            <Input id={`${idPrefix}-chapter`} value={value.chapter} onChange={(e) => set({ chapter: e.target.value })} />
          </Field>
        )}
      </div>

      <Field>
        <FieldLabel htmlFor={`${idPrefix}-text`}>Question</FieldLabel>
        <Textarea
          id={`${idPrefix}-text`}
          rows={3}
          value={value.questionText}
          onChange={(e) => set({ questionText: e.target.value })}
          placeholder="What is the value of x in 2x + 6 = 14?"
        />
      </Field>

      {usesOptions ? (
        <Field>
          <FieldLabel>Options</FieldLabel>
          <FieldDescription>Select the option that is correct.</FieldDescription>
          <RadioGroup
            value={String(value.correctOptionIndex)}
            onValueChange={(v) => set({ correctOptionIndex: Number(v) })}
            className="gap-2"
          >
            {(isTrueFalse ? TRUE_FALSE_OPTIONS : value.options).map((opt, i) => (
              <div key={i} className="flex items-center gap-2">
                <RadioGroupItem value={String(i)} id={`${idPrefix}-correct-${i}`} aria-label={`Option ${i + 1} is correct`} />
                {isTrueFalse ? (
                  <label htmlFor={`${idPrefix}-correct-${i}`} className="text-sm">
                    {opt}
                  </label>
                ) : (
                  <>
                    <Input
                      value={opt}
                      onChange={(e) => setOption(i, e.target.value)}
                      placeholder={`Option ${i + 1}`}
                      aria-label={`Option ${i + 1}`}
                      className="flex-1"
                    />
                    {value.options.length > 2 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remove option ${i + 1}`}
                        onClick={() => {
                          const options = value.options.filter((_, idx) => idx !== i);
                          set({
                            options,
                            correctOptionIndex:
                              value.correctOptionIndex > i
                                ? value.correctOptionIndex - 1
                                : Math.min(value.correctOptionIndex, options.length - 1),
                          });
                        }}
                      >
                        <X />
                      </Button>
                    )}
                  </>
                )}
              </div>
            ))}
          </RadioGroup>
          {!isTrueFalse && value.options.length < 6 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="mt-1 self-start"
              onClick={() => set({ options: [...value.options, ''] })}
            >
              <Plus />
              Add option
            </Button>
          )}
        </Field>
      ) : (
        <Field>
          <FieldLabel htmlFor={`${idPrefix}-answer`}>
            {value.type === 'numerical' ? 'Correct answer' : 'Model answer (optional)'}
          </FieldLabel>
          <Input
            id={`${idPrefix}-answer`}
            value={value.correctAnswer}
            onChange={(e) => set({ correctAnswer: e.target.value })}
            inputMode={value.type === 'numerical' ? 'decimal' : undefined}
          />
          <FieldDescription>
            {value.type === 'numerical'
              ? 'Marked automatically. The student’s answer must match this text exactly.'
              : `Kept for the teacher marking ${questionTypeLabel(value.type).toLowerCase()} answers. Students never see it.`}
          </FieldDescription>
        </Field>
      )}

      {!compact && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor={`${idPrefix}-topic`}>Topic (optional)</FieldLabel>
              <Input id={`${idPrefix}-topic`} value={value.topic} onChange={(e) => set({ topic: e.target.value })} />
            </Field>
            <Field>
              <FieldLabel htmlFor={`${idPrefix}-tags`}>Tags (optional)</FieldLabel>
              <Input
                id={`${idPrefix}-tags`}
                value={value.tags}
                onChange={(e) => set({ tags: e.target.value })}
                placeholder="algebra, board exam"
              />
              <FieldDescription>Separate tags with commas.</FieldDescription>
            </Field>
          </div>
          <Field>
            <FieldLabel htmlFor={`${idPrefix}-explanation`}>Explanation (optional)</FieldLabel>
            <Textarea
              id={`${idPrefix}-explanation`}
              rows={2}
              value={value.explanation}
              onChange={(e) => set({ explanation: e.target.value })}
            />
            <FieldDescription>Shown to students when they review a completed exam.</FieldDescription>
          </Field>
        </>
      )}
    </FieldGroup>
  );
}
