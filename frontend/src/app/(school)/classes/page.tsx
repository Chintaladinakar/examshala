'use client';

import * as React from 'react';
import { Building2, MoreHorizontal, Plus, RotateCw, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { TableEmptyRow, TableFrame, TableLoadingRows } from '@/components/app/data-table';
import { PageHeader } from '@/components/app/page-header';
import { StatStrip } from '@/components/app/stat-strip';
import { ErrorState, StatSkeleton } from '@/components/app/states';
import { SearchInput, Toolbar } from '@/components/app/toolbar';
import { ClassMembersDialog, type ClassMembers } from '@/components/school/classes/class-members-dialog';
import { CreateClassDialog } from '@/components/school/classes/create-class-dialog';
import { useSchool } from '@/components/shell/school-shell';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '@/lib/api';
import { getUserFriendlyErrorMessage } from '@/lib/error-handler';
import { formatDate, formatNumber, pluralize } from '@/lib/format';

type Person = { id: string; name: string; email: string; isActive?: boolean };
type ClassResponse = {
  id: string;
  name: string;
  createdAt: string;
  students?: { Student: Person | null }[];
  teachers?: { Teacher: Person | null }[];
};
type ClassRow = ClassMembers & { createdAt: string };

function toRow(klass: ClassResponse): ClassRow {
  return {
    id: klass.id,
    name: klass.name,
    createdAt: klass.createdAt,
    students: (klass.students ?? []).map((s) => s.Student).filter((s): s is Person => Boolean(s)),
    teachers: (klass.teachers ?? []).map((t) => t.Teacher).filter((t): t is Person => Boolean(t)),
  };
}

export default function ClassesPage() {
  const { isPrincipal } = useSchool();

  const [classes, setClasses] = React.useState<ClassRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);
  const [search, setSearch] = React.useState('');
  const [createOpen, setCreateOpen] = React.useState(false);
  const [members, setMembers] = React.useState<ClassRow | null>(null);
  const [toDelete, setToDelete] = React.useState<ClassRow | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<ClassResponse[]>('/api/classes');
      setClasses((Array.isArray(data) ? data : []).map(toRow));
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const filtered = React.useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return classes;
    return classes.filter((c) => c.name.toLowerCase().includes(query));
  }, [classes, search]);

  const stats = React.useMemo(() => {
    const studentIds = new Set<string>();
    const teacherIds = new Set<string>();
    for (const klass of classes) {
      for (const student of klass.students) studentIds.add(student.id);
      for (const teacher of klass.teachers) teacherIds.add(teacher.id);
    }
    const seats = classes.reduce((sum, klass) => sum + klass.students.length, 0);
    return {
      classes: classes.length,
      students: studentIds.size,
      teachers: teacherIds.size,
      average: classes.length > 0 ? Math.round(seats / classes.length) : 0,
    };
  }, [classes]);

  async function deleteClass(klass: ClassRow) {
    try {
      await api.delete(`/api/classes/${encodeURIComponent(klass.id)}`);
      setClasses((prev) => prev.filter((c) => c.id !== klass.id));
      toast.success(`${klass.name} deleted`);
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: 'delete' }));
      throw err;
    }
  }

  const columns = 5;

  return (
    <>
      <PageHeader
        title="Classes"
        description={
          loading
            ? 'Groups of students that attendance, timetables and exams are organised by.'
            : isPrincipal
              ? `${pluralize(classes.length, 'class', 'classes')} in this workspace.`
              : `${pluralize(classes.length, 'class', 'classes')} assigned to you.`
        }
        actions={
          isPrincipal ? (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus />
              Create class
            </Button>
          ) : undefined
        }
      />

      {loading && classes.length === 0 ? <StatSkeleton count={4} /> : null}
      {!loading && !error && classes.length > 1 && (
        <StatStrip
          stats={[
            { label: 'Classes', value: formatNumber(stats.classes) },
            { label: 'Students assigned', value: formatNumber(stats.students) },
            { label: 'Teachers assigned', value: formatNumber(stats.teachers) },
            { label: 'Average class size', value: formatNumber(stats.average) },
          ]}
          className="mb-6"
        />
      )}

      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search classes" />
        <Button
          variant="ghost"
          size="icon"
          className="ml-auto"
          aria-label="Refresh"
          onClick={() => void load()}
          disabled={loading}
        >
          <RotateCw className={loading ? 'animate-spin' : undefined} />
        </Button>
      </Toolbar>

      {error && !loading ? (
        <TableFrame>
          <ErrorState error={error} onRetry={() => void load()} />
        </TableFrame>
      ) : (
        <TableFrame>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">Class</TableHead>
                <TableHead className="text-right">Students</TableHead>
                <TableHead className="text-right">Teachers</TableHead>
                <TableHead className="hidden md:table-cell">Created</TableHead>
                <TableHead className="w-12 pr-4" aria-label="Actions" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableLoadingRows columns={columns} />
              ) : filtered.length === 0 ? (
                classes.length === 0 ? (
                  <TableEmptyRow
                    columns={columns}
                    title={isPrincipal ? 'No classes yet' : 'No classes assigned to you'}
                    description={
                      isPrincipal
                        ? 'Create a class, then assign students and teachers to it.'
                        : 'You will see a class here once the principal assigns you to one.'
                    }
                    action={
                      isPrincipal ? (
                        <Button variant="outline" onClick={() => setCreateOpen(true)}>
                          <Plus />
                          Create class
                        </Button>
                      ) : undefined
                    }
                  />
                ) : (
                  <TableEmptyRow
                    columns={columns}
                    title="No classes match"
                    description="Try a different name."
                    action={
                      <Button variant="ghost" onClick={() => setSearch('')}>
                        Clear search
                      </Button>
                    }
                  />
                )
              ) : (
                filtered.map((klass) => (
                  <TableRow key={klass.id}>
                    <TableCell className="pl-4">
                      <button
                        type="button"
                        onClick={() => setMembers(klass)}
                        className="flex items-center gap-3 rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span className="flex size-7 shrink-0 items-center justify-center rounded-md border">
                          <Building2 className="size-3.5 text-muted-foreground" />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate font-medium hover:underline">{klass.name}</span>
                          <span className="block truncate text-xs text-muted-foreground md:hidden">
                            {formatDate(klass.createdAt)}
                          </span>
                        </span>
                      </button>
                    </TableCell>
                    <TableCell className="text-right tabular">{formatNumber(klass.students.length)}</TableCell>
                    <TableCell className="text-right tabular">{formatNumber(klass.teachers.length)}</TableCell>
                    <TableCell className="hidden text-muted-foreground md:table-cell">
                      {formatDate(klass.createdAt)}
                    </TableCell>
                    <TableCell className="pr-4 text-right">
                      {!isPrincipal ? (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Members of ${klass.name}`}
                          onClick={() => setMembers(klass)}
                        >
                          <Users />
                        </Button>
                      ) : (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${klass.name}`}>
                              <MoreHorizontal />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onSelect={() => setMembers(klass)}>
                              <Users />
                              Manage members
                            </DropdownMenuItem>
                            <DropdownMenuItem variant="destructive" onSelect={() => setToDelete(klass)}>
                              <Trash2 />
                              Delete class
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableFrame>
      )}

      <CreateClassDialog open={createOpen} onOpenChange={setCreateOpen} onCreated={() => void load()} />

      <ClassMembersDialog
        klass={members}
        canManage={isPrincipal}
        open={members !== null}
        onOpenChange={(open) => !open && setMembers(null)}
        onSaved={() => void load()}
      />

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={`Delete ${toDelete?.name}?`}
        description="Its attendance records, assignments, materials, exams and timetable slots are deleted with it. Student and teacher accounts stay in the workspace."
        confirmLabel="Delete class"
        destructive
        onConfirm={async () => {
          if (toDelete) await deleteClass(toDelete);
        }}
      />
    </>
  );
}
