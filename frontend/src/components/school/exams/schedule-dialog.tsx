'use client';

import * as React from 'react';
import { toast } from 'sonner';
import { toLocalInputValue, type Exam } from '@/components/school/exams/exam-model';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { api } from '@/lib/api';
import { getUserFriendlyErrorMessage } from '@/lib/error-handler';

/**
 * Publishes an exam, or changes the window of one that is already published.
 * Both are the same call: PATCH /api/exams/:id/status with the status and the
 * optional schedule. Outside the window the API refuses to start an attempt.
 */
export function ScheduleDialog({
  open,
  onOpenChange,
  exam,
  mode,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  exam: Exam;
  mode: 'publish' | 'reschedule';
  onDone: (updated: Exam) => void;
}) {
  const [start, setStart] = React.useState('');
  const [end, setEnd] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setStart(toLocalInputValue(exam.scheduledStart));
    setEnd(toLocalInputValue(exam.scheduledEnd));
    setError(null);
  }, [open, exam.scheduledStart, exam.scheduledEnd]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (start && end && Date.parse(end) <= Date.parse(start)) {
      setError('The exam has to close after it opens.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const updated = await api.patch<Exam>(`/api/exams/${exam.id}/status`, {
        status: 'published',
        scheduledStart: start ? new Date(start).toISOString() : null,
        scheduledEnd: end ? new Date(end).toISOString() : null,
      });
      toast.success(mode === 'publish' ? 'Exam published' : 'Schedule updated');
      onDone(updated);
      onOpenChange(false);
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: 'update' }));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="space-y-5">
          <DialogHeader>
            <DialogTitle>{mode === 'publish' ? 'Publish this exam' : 'Change the schedule'}</DialogTitle>
            <DialogDescription>
              {exam.Class?.name
                ? `Students in ${exam.Class.name} can sit the exam inside this window.`
                : 'Students can sit the exam inside this window.'}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="exam-start">Opens (optional)</FieldLabel>
              <Input id="exam-start" type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} />
            </Field>
            <Field>
              <FieldLabel htmlFor="exam-end">Closes (optional)</FieldLabel>
              <Input id="exam-end" type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} />
              <FieldDescription>Leave both empty to open it as soon as you publish.</FieldDescription>
            </Field>
          </div>

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy && <Spinner />}
              {mode === 'publish' ? 'Publish' : 'Save schedule'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
