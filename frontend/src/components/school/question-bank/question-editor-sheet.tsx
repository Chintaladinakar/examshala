'use client';

import * as React from 'react';
import { toast } from 'sonner';
import {
  QuestionFormFields,
  emptyQuestionForm,
  questionFormToPayload,
  questionToForm,
  validateQuestionForm,
  type QuestionFormValue,
} from '@/components/school/question-bank/question-form';
import type { Question } from '@/components/school/question-bank/question-model';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Spinner } from '@/components/ui/spinner';
import { api } from '@/lib/api';
import { getUserFriendlyErrorMessage } from '@/lib/error-handler';

/**
 * Writes a new bank question or edits an existing one.
 * New questions by a teacher arrive as `pending` and need principal approval;
 * a principal's own questions are approved on creation (API rule).
 */
export function QuestionEditorSheet({
  open,
  onOpenChange,
  question,
  subjectOptions,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Null creates a new question. */
  question: Question | null;
  subjectOptions: string[];
  onSaved: (question: Question, mode: 'create' | 'update') => void;
}) {
  const [value, setValue] = React.useState<QuestionFormValue>(() => emptyQuestionForm());
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setError(null);
    setValue(question ? questionToForm(question) : emptyQuestionForm());
  }, [open, question]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const problem = validateQuestionForm(value);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const payload = questionFormToPayload(value);
      const saved = question
        ? await api.patch<Question>(`/api/questions/${question.id}`, payload)
        : await api.post<Question>('/api/questions', payload);
      toast.success(question ? 'Question updated' : 'Question added to the bank');
      onSaved(saved, question ? 'update' : 'create');
      onOpenChange(false);
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: question ? 'update' : 'create' }));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <SheetContent className="w-full gap-0 sm:max-w-xl!">
        <SheetHeader className="border-b p-4 md:p-5">
          <SheetTitle>{question ? 'Edit question' : 'New question'}</SheetTitle>
          <SheetDescription>
            {question
              ? 'Changes apply to exams that have not been attempted yet.'
              : 'Questions live in the bank until you add them to an exam.'}
          </SheetDescription>
        </SheetHeader>

        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto p-4 md:p-5">
            <QuestionFormFields value={value} onChange={setValue} subjectOptions={subjectOptions} />
            {error && (
              <p role="alert" className="mt-4 text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
          <SheetFooter className="flex-row justify-end gap-2 border-t p-4 md:p-5">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Spinner />}
              {question ? 'Save changes' : 'Add question'}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
