'use client';

import * as React from 'react';
import Link from 'next/link';
import { BookOpen, LayoutGrid, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { Panel } from '@/components/app/panel';
import { EmptyState } from '@/components/app/states';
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
import { serverErrorMessage } from '@/lib/error-handler';
import { formatNumber, pluralize } from '@/lib/format';
import type { SettingsClassRow, SettingsSubjectRow } from './settings-model';

export type DepartmentOption = { id: string; name: string };

const NO_DEPARTMENT = '__none__';

/* -------------------------------------------------------------------------- */
/* Add class or subject                                                        */
/* -------------------------------------------------------------------------- */

/**
 * Creates one class or one subject. Both go through
 * POST /api/principal/settings, the same call the workspace setup screen uses.
 */
export function AddEntityDialog({
  kind,
  open,
  onOpenChange,
  departments,
  onCreated,
}: {
  kind: 'class' | 'subject';
  open: boolean;
  onOpenChange: (open: boolean) => void;
  departments: DepartmentOption[];
  onCreated: () => void;
}) {
  const [name, setName] = React.useState('');
  const [departmentId, setDepartmentId] = React.useState(NO_DEPARTMENT);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setName('');
    setDepartmentId(NO_DEPARTMENT);
  }, [open]);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setSubmitting(true);
    try {
      await api.post('/api/principal/settings', {
        entityType: kind,
        name: trimmed,
        departmentId: kind === 'class' && departmentId !== NO_DEPARTMENT ? departmentId : undefined,
      });
      toast.success(kind === 'class' ? `${trimmed} added` : `${trimmed} added to the curriculum`);
      onCreated();
      onOpenChange(false);
    } catch (err) {
      toast.error(serverErrorMessage(err, 'create'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !submitting && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={onSubmit} className="space-y-5">
          <DialogHeader>
            <DialogTitle>{kind === 'class' ? 'Add a class' : 'Add a subject'}</DialogTitle>
            <DialogDescription>
              {kind === 'class'
                ? 'Students and teachers are assigned to it from the Classes screen.'
                : 'Subjects are taught by teachers and used on the timetable and in exams.'}
            </DialogDescription>
          </DialogHeader>

          <FieldGroup className="gap-4">
            <Field>
              <FieldLabel htmlFor="entity-name">{kind === 'class' ? 'Class name' : 'Subject name'}</FieldLabel>
              <Input
                id="entity-name"
                required
                autoFocus
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={kind === 'class' ? 'Class 11 – C' : 'Computer Science'}
              />
            </Field>
            {kind === 'class' && departments.length > 0 && (
              <Field>
                <FieldLabel htmlFor="entity-department">Department (optional)</FieldLabel>
                <Select value={departmentId} onValueChange={setDepartmentId}>
                  <SelectTrigger id="entity-department" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_DEPARTMENT}>No department</SelectItem>
                    {departments.map((department) => (
                      <SelectItem key={department.id} value={department.id}>
                        {department.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldDescription>Used to group classes and subjects in reports.</FieldDescription>
              </Field>
            )}
          </FieldGroup>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting || name.trim() === ''}>
              {submitting && <Spinner />}
              {kind === 'class' ? 'Add class' : 'Add subject'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* -------------------------------------------------------------------------- */
/* Classes                                                                     */
/* -------------------------------------------------------------------------- */

export function ClassesPanel({
  classes,
  departments,
  onChanged,
}: {
  classes: SettingsClassRow[];
  departments: DepartmentOption[];
  onChanged: () => void;
}) {
  const [addOpen, setAddOpen] = React.useState(false);
  const [toDelete, setToDelete] = React.useState<SettingsClassRow | null>(null);

  async function deleteClass(row: SettingsClassRow) {
    try {
      await api.patch('/api/principal/settings', { action: 'archive_class', classId: row.id });
      toast.success(`${row.name} deleted`);
      onChanged();
    } catch (err) {
      toast.error(serverErrorMessage(err, 'delete'));
      throw err;
    }
  }

  return (
    <>
      <Panel
        title="Classes"
        description={classes.length > 0 ? pluralize(classes.length, 'class', 'classes') : undefined}
        action={
          <>
            <Button asChild variant="ghost" size="sm">
              <Link href="/classes">Manage</Link>
            </Button>
            <Button variant="outline" size="sm" type="button" onClick={() => setAddOpen(true)}>
              <Plus />
              Add class
            </Button>
          </>
        }
        flush
      >
        {classes.length === 0 ? (
          <EmptyState
            icon={LayoutGrid}
            title="No classes yet"
            description="A class holds students, a timetable and attendance. Add the first one to start enrolling students."
            action={
              <Button variant="outline" type="button" onClick={() => setAddOpen(true)}>
                <Plus />
                Add class
              </Button>
            }
          />
        ) : (
          <ul className="divide-y">
            {classes.map((row) => (
              <li key={row.id} className="flex items-center gap-3 px-4 py-3 md:px-5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{row.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {[
                      `${formatNumber(row.studentCount)} ${row.studentCount === 1 ? 'student' : 'students'}`,
                      `${formatNumber(row.teacherCount)} ${row.teacherCount === 1 ? 'teacher' : 'teachers'}`,
                      row.department?.name,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  type="button"
                  aria-label={`Delete ${row.name}`}
                  onClick={() => setToDelete(row)}
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <AddEntityDialog
        kind="class"
        open={addOpen}
        onOpenChange={setAddOpen}
        departments={departments}
        onCreated={onChanged}
      />

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(next) => !next && setToDelete(null)}
        title={`Delete ${toDelete?.name ?? 'this class'}?`}
        description={
          toDelete
            ? `Its ${pluralize(toDelete.studentCount, 'student')} and ${pluralize(
                toDelete.teacherCount,
                'teacher'
              )} lose this class, and its timetable slots, attendance and assignments are deleted with it. This cannot be undone.`
            : undefined
        }
        confirmLabel="Delete class"
        destructive
        onConfirm={async () => {
          if (toDelete) await deleteClass(toDelete);
        }}
      />
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Subjects                                                                    */
/* -------------------------------------------------------------------------- */

export function SubjectsPanel({
  subjects,
  onChanged,
}: {
  subjects: SettingsSubjectRow[];
  onChanged: () => void;
}) {
  const [addOpen, setAddOpen] = React.useState(false);

  return (
    <>
      <Panel
        title="Subjects"
        description={subjects.length > 0 ? pluralize(subjects.length, 'subject') : undefined}
        action={
          <>
            <Button asChild variant="ghost" size="sm">
              <Link href="/principal/subjects">Manage</Link>
            </Button>
            <Button variant="outline" size="sm" type="button" onClick={() => setAddOpen(true)}>
              <Plus />
              Add subject
            </Button>
          </>
        }
        flush
      >
        {subjects.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No subjects yet"
            description="Subjects name what is taught. Teachers, timetable slots and exams are all attached to one."
            action={
              <Button variant="outline" type="button" onClick={() => setAddOpen(true)}>
                <Plus />
                Add subject
              </Button>
            }
          />
        ) : (
          <ul className="divide-y">
            {subjects.map((row) => (
              <li key={row.id} className="flex items-center justify-between gap-3 px-4 py-3 md:px-5">
                <span className="min-w-0 truncate text-sm">{row.name}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <AddEntityDialog
        kind="subject"
        open={addOpen}
        onOpenChange={setAddOpen}
        departments={[]}
        onCreated={onChanged}
      />
    </>
  );
}
