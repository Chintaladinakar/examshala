'use client';

import * as React from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { getUserFriendlyErrorMessage } from '@/lib/error-handler';
import { toLocalInputValue, type Assignment, type ClassLite } from './types';

/**
 * Creates an assignment (`POST /api/assignments`) or edits one
 * (`PATCH /api/assignments/:id`). The class is fixed after creation because the
 * update endpoint does not accept `classId`.
 */
export function AssignmentDialog({
  open,
  onOpenChange,
  classes,
  assignment,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  classes: ClassLite[];
  /** Present for edit, absent for create. */
  assignment?: Assignment | null;
  onSaved: (saved: Assignment | null) => void;
}) {
  const editing = Boolean(assignment);
  const [classId, setClassId] = React.useState('');
  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [dueDate, setDueDate] = React.useState('');
  const [subject, setSubject] = React.useState('');
  const [marks, setMarks] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);

  // Reset the form each time the dialog opens so a cancelled edit never leaks
  // into the next one.
  React.useEffect(() => {
    if (!open) return;
    setClassId(assignment?.classId ?? classes[0]?.id ?? '');
    setTitle(assignment?.title ?? '');
    setDescription(assignment?.description ?? '');
    setDueDate(toLocalInputValue(assignment?.dueDate));
    setSubject(assignment?.subject ?? '');
    setMarks(assignment?.marks != null ? String(assignment.marks) : '');
  }, [open, assignment, classes]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const due = new Date(dueDate);
    if (Number.isNaN(due.getTime())) {
      toast.error('Enter a due date and time.');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        dueDate: due.toISOString(),
        subject: subject.trim() || undefined,
        marks: marks.trim() ? Number(marks) : undefined,
      };
      if (editing && assignment) {
        const saved = await api.patch<Assignment>(`/api/assignments/${assignment.id}`, payload);
        toast.success('Assignment updated');
        onSaved(saved ?? null);
      } else {
        await api.post<Assignment>('/api/assignments', { ...payload, classId });
        toast.success('Assignment published to the class');
        onSaved(null);
      }
      onOpenChange(false);
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: editing ? 'update' : 'create' }));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !submitting && onOpenChange(next)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <form onSubmit={onSubmit} className="space-y-5">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit assignment' : 'New assignment'}</DialogTitle>
            <DialogDescription>
              {editing
                ? 'Changes are visible to the class immediately.'
                : 'Students in the class see it as soon as you publish.'}
            </DialogDescription>
          </DialogHeader>

          <FieldGroup className="gap-4">
            <Field>
              <FieldLabel htmlFor="assignment-class">Class</FieldLabel>
              <Select value={classId} onValueChange={setClassId} disabled={editing}>
                <SelectTrigger id="assignment-class" className="w-full">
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
              {editing && <FieldDescription>An assignment stays with the class it was set for.</FieldDescription>}
            </Field>

            <Field>
              <FieldLabel htmlFor="assignment-title">Title</FieldLabel>
              <Input
                id="assignment-title"
                required
                maxLength={300}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Physics lab report"
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="assignment-description">Instructions</FieldLabel>
              <Textarea
                id="assignment-description"
                required
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What students must do, and what to hand in."
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="assignment-due">Due</FieldLabel>
                <Input
                  id="assignment-due"
                  type="datetime-local"
                  required
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="assignment-marks">Maximum marks (optional)</FieldLabel>
                <Input
                  id="assignment-marks"
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={marks}
                  onChange={(e) => setMarks(e.target.value)}
                  placeholder="25"
                />
              </Field>
            </div>

            <Field>
              <FieldLabel htmlFor="assignment-subject">Subject (optional)</FieldLabel>
              <Input
                id="assignment-subject"
                maxLength={200}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Physics"
              />
            </Field>
          </FieldGroup>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting || (!editing && !classId)}>
              {submitting && <Spinner />}
              {editing ? 'Save changes' : 'Publish assignment'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
