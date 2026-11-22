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
import { Spinner } from '@/components/ui/spinner';
import { api } from '@/lib/api';
import { serverMessage } from '@/components/school/people/people-shared';

export type Department = {
  id: string;
  name: string;
  classCount: number;
  subjectCount: number;
  createdAt: string;
};

export function DepartmentDialog({
  open,
  onOpenChange,
  editing,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Null creates a new department. */
  editing: Department | null;
  onSaved: (department: Department) => void;
}) {
  const [name, setName] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (open) setName(editing?.name ?? '');
  }, [open, editing]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (editing) {
        const updated = await api.patch<{ id: string; name: string }>(
          `/api/principal/departments/${encodeURIComponent(editing.id)}`,
          { name: name.trim() }
        );
        onSaved({ ...editing, name: updated.name });
        toast.success('Department renamed');
      } else {
        const created = await api.post<Department>('/api/principal/departments', { name: name.trim() });
        onSaved(created);
        toast.success('Department added');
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
      <DialogContent className="sm:max-w-sm">
        <form onSubmit={onSubmit} className="space-y-5">
          <DialogHeader>
            <DialogTitle>{editing ? 'Rename department' : 'Add a department'}</DialogTitle>
            <DialogDescription>
              {editing
                ? 'Classes and subjects stay where they are.'
                : 'Departments group the classes and subjects they own.'}
            </DialogDescription>
          </DialogHeader>

          <FieldGroup className="gap-4">
            <Field>
              <FieldLabel htmlFor="department-name">Name</FieldLabel>
              <Input
                id="department-name"
                required
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Science"
              />
              <FieldDescription>Each department name is used once per workspace.</FieldDescription>
            </Field>
          </FieldGroup>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting || !name.trim()}>
              {submitting && <Spinner />}
              {editing ? 'Save name' : 'Add department'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
