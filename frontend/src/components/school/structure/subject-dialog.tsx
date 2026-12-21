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
import { api } from '@/lib/api';
import { serverMessage, type Option } from '@/components/school/people/people-shared';

const NONE = '__none__';

export type Subject = {
  id: string;
  name: string;
  code: string | null;
  department: Option | null;
  teachers: Option[];
};

export function SubjectDialog({
  open,
  onOpenChange,
  editing,
  departments,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Null creates a new subject. */
  editing: Subject | null;
  departments: Option[];
  onSaved: (subject: Subject) => void;
}) {
  const [name, setName] = React.useState('');
  const [code, setCode] = React.useState('');
  const [departmentId, setDepartmentId] = React.useState(NONE);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setName(editing?.name ?? '');
    setCode(editing?.code ?? '');
    setDepartmentId(editing?.department?.id ?? NONE);
  }, [open, editing]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const department = departmentId === NONE ? null : departmentId;
    try {
      if (editing) {
        const updated = await api.patch<Omit<Subject, 'teachers'>>(
          `/api/principal/subjects/${encodeURIComponent(editing.id)}`,
          { name: name.trim(), code: code.trim(), departmentId: department }
        );
        onSaved({ ...editing, name: updated.name, code: updated.code, department: updated.department });
        toast.success('Subject saved');
      } else {
        const created = await api.post<Subject>('/api/principal/subjects', {
          name: name.trim(),
          code: code.trim() || undefined,
          departmentId: department ?? undefined,
        });
        onSaved({ ...created, teachers: created.teachers ?? [] });
        toast.success('Subject added');
      }
      onOpenChange(false);
    } catch (err) {
      toast.error(serverMessage(err, editing ? 'update' : 'create'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !submitting && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={onSubmit} className="space-y-5">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit subject' : 'Add a subject'}</DialogTitle>
            <DialogDescription>
              Subjects are what teachers are assigned to and what timetable slots point at.
            </DialogDescription>
          </DialogHeader>

          <FieldGroup className="gap-4">
            <Field>
              <FieldLabel htmlFor="subject-name">Name</FieldLabel>
              <Input
                id="subject-name"
                required
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Physics"
              />
              <FieldDescription>Each subject name is used once per workspace.</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="subject-code">Code (optional)</FieldLabel>
              <Input
                id="subject-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="PHY-101"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="subject-department">Department</FieldLabel>
              <Select value={departmentId} onValueChange={setDepartmentId}>
                <SelectTrigger id="subject-department" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>No department</SelectItem>
                  {departments.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </FieldGroup>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting || !name.trim()}>
              {submitting && <Spinner />}
              {editing ? 'Save subject' : 'Add subject'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
