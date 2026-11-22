'use client';

import * as React from 'react';
import { toast } from 'sonner';
import { EmptyState, ErrorState } from '@/components/app/states';
import { SearchInput } from '@/components/app/toolbar';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api } from '@/lib/api';
import { initialsFor } from '@/lib/client-auth';
import { getUserFriendlyErrorMessage } from '@/lib/error-handler';
import { pluralize } from '@/lib/format';

export type Person = { id: string; name: string; email: string; isActive?: boolean };
export type ClassMembers = {
  id: string;
  name: string;
  students: Person[];
  teachers: Person[];
};

type Tab = 'students' | 'teachers';

function PersonRow({
  person,
  checked,
  onToggle,
}: {
  person: Person;
  checked?: boolean;
  onToggle?: (next: boolean) => void;
}) {
  const content = (
    <>
      <Avatar className="size-7 shrink-0 rounded-md">
        <AvatarFallback className="rounded-md text-[11px]">{initialsFor(person.name)}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{person.name}</p>
        <p className="truncate text-xs text-muted-foreground">{person.email}</p>
      </div>
    </>
  );

  if (!onToggle) {
    return <div className="flex items-center gap-3 px-2 py-2">{content}</div>;
  }

  return (
    <label className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-accent/50">
      <Checkbox checked={checked} onCheckedChange={(value) => onToggle(value === true)} />
      {content}
    </label>
  );
}

/**
 * Members of one class. Principals pick students and teachers and save the two
 * lists; everyone else reads the roster.
 */
export function ClassMembersDialog({
  klass,
  canManage,
  open,
  onOpenChange,
  onSaved,
}: {
  klass: ClassMembers | null;
  canManage: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const [tab, setTab] = React.useState<Tab>('students');
  const [search, setSearch] = React.useState('');
  const [allStudents, setAllStudents] = React.useState<Person[]>([]);
  const [allTeachers, setAllTeachers] = React.useState<Person[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<unknown>(null);
  const [studentIds, setStudentIds] = React.useState<string[]>([]);
  const [teacherIds, setTeacherIds] = React.useState<string[]>([]);
  const [saving, setSaving] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [students, teachers] = await Promise.all([
        api.get<Person[]>('/api/students'),
        api.get<Person[]>('/api/teachers'),
      ]);
      setAllStudents(Array.isArray(students) ? students : []);
      setAllTeachers(Array.isArray(teachers) ? teachers : []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (!open || !klass) return;
    setTab('students');
    setSearch('');
    setStudentIds(klass.students.map((s) => s.id));
    setTeacherIds(klass.teachers.map((t) => t.id));
    if (canManage) void load();
  }, [open, klass, canManage, load]);

  if (!klass) return null;

  const selected = tab === 'students' ? studentIds : teacherIds;
  const setSelected = tab === 'students' ? setStudentIds : setTeacherIds;
  const source = canManage
    ? tab === 'students'
      ? allStudents
      : allTeachers
    : tab === 'students'
      ? klass.students
      : klass.teachers;

  const query = search.trim().toLowerCase();
  const visible = query
    ? source.filter((p) => `${p.name} ${p.email}`.toLowerCase().includes(query))
    : source;

  async function save() {
    if (!klass) return;
    setSaving(true);
    try {
      await api.patch('/api/classes/assign', { classId: klass.id, studentIds, teacherIds });
      toast.success(`Members of ${klass.name} updated`);
      onSaved();
      onOpenChange(false);
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: 'update' }));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{canManage ? `Members of ${klass.name}` : klass.name}</DialogTitle>
          <DialogDescription>
            {canManage
              ? 'Tick everyone who belongs to this class. Saving replaces the current lists.'
              : `${pluralize(klass.students.length, 'student')} and ${pluralize(klass.teachers.length, 'teacher')} in this class.`}
          </DialogDescription>
        </DialogHeader>

        <Tabs value={tab} onValueChange={(value) => setTab(value as Tab)}>
          <TabsList className="w-full">
            <TabsTrigger value="students" className="flex-1">
              Students{canManage ? ` (${studentIds.length})` : ` (${klass.students.length})`}
            </TabsTrigger>
            <TabsTrigger value="teachers" className="flex-1">
              Teachers{canManage ? ` (${teacherIds.length})` : ` (${klass.teachers.length})`}
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {source.length > 8 && <SearchInput value={search} onChange={setSearch} placeholder="Search by name or email" className="w-full sm:w-full" />}

        <div className="min-h-56">
          {error ? (
            <ErrorState error={error} onRetry={() => void load()} compact />
          ) : loading ? (
            <div className="space-y-2 py-1">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 px-2 py-2">
                  <Skeleton className="size-7 rounded-md" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-3.5 w-32" />
                    <Skeleton className="h-3 w-44" />
                  </div>
                </div>
              ))}
            </div>
          ) : visible.length === 0 ? (
            <EmptyState
              title={
                query
                  ? `No ${tab} match “${search.trim()}”`
                  : canManage
                    ? `No ${tab} in this workspace yet`
                    : `No ${tab} in this class yet`
              }
              description={
                query
                  ? 'Try a different name or email.'
                  : canManage
                    ? `Add ${tab} to the workspace first, then assign them here.`
                    : 'The principal assigns members to a class.'
              }
            />
          ) : (
            <div className="max-h-64 divide-y overflow-y-auto">
              {visible.map((person) => (
                <PersonRow
                  key={person.id}
                  person={person}
                  checked={canManage ? selected.includes(person.id) : undefined}
                  onToggle={
                    canManage
                      ? (next) =>
                          setSelected((prev) =>
                            next ? [...new Set([...prev, person.id])] : prev.filter((id) => id !== person.id)
                          )
                      : undefined
                  }
                />
              ))}
            </div>
          )}
        </div>

        <DialogFooter className={canManage ? 'sm:justify-between' : undefined}>
          {canManage && !loading && !error && visible.length > 0 && (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setSelected((prev) => [...new Set([...prev, ...visible.map((p) => p.id)])])}
              >
                Select all
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setSelected((prev) => prev.filter((id) => !visible.some((p) => p.id === id)))}
              >
                Clear
              </Button>
            </div>
          )}
          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>
              {canManage ? 'Cancel' : 'Close'}
            </Button>
            {canManage && (
              <Button type="button" onClick={() => void save()} disabled={saving || loading}>
                {saving && <Spinner />}
                Save members
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
