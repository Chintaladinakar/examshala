'use client';

import * as React from 'react';
import { BookOpen, MoreHorizontal, Pencil, Plus, RotateCw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { TableEmptyRow, TableFrame, TableLoadingRows } from '@/components/app/data-table';
import { PageHeader } from '@/components/app/page-header';
import { ErrorState } from '@/components/app/states';
import { SearchInput, Toolbar } from '@/components/app/toolbar';
import { NameList, PrincipalOnly, serverMessage, type Option } from '@/components/school/people/people-shared';
import { SubjectDialog, type Subject } from '@/components/school/structure/subject-dialog';
import { useSchool } from '@/components/shell/school-shell';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '@/lib/api';
import { formatNumber, pluralize } from '@/lib/format';

const ALL = '__all__';
const NONE = '__none__';

export default function PrincipalSubjectsPage() {
  const { principalMode } = useSchool();

  const [subjects, setSubjects] = React.useState<Subject[]>([]);
  const [departments, setDepartments] = React.useState<Option[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);
  const [search, setSearch] = React.useState('');
  const [departmentFilter, setDepartmentFilter] = React.useState(ALL);
  const [dialog, setDialog] = React.useState<{ editing: Subject | null } | null>(null);
  const [toDelete, setToDelete] = React.useState<Subject | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [subjectData, departmentData] = await Promise.all([
        api.get<Subject[]>('/api/principal/subjects'),
        api.get<{ id: string; name: string }[]>('/api/principal/departments'),
      ]);
      setSubjects(Array.isArray(subjectData) ? subjectData : []);
      setDepartments((Array.isArray(departmentData) ? departmentData : []).map((d) => ({ id: d.id, name: d.name })));
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (principalMode) void load();
    else setLoading(false);
  }, [principalMode, load]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return subjects.filter((s) => {
      const matchText = !q || `${s.name} ${s.code ?? ''}`.toLowerCase().includes(q);
      const matchDepartment =
        departmentFilter === ALL ||
        (departmentFilter === NONE ? !s.department : s.department?.id === departmentFilter);
      return matchText && matchDepartment;
    });
  }, [subjects, search, departmentFilter]);

  async function remove(subject: Subject) {
    try {
      await api.delete(`/api/principal/subjects/${encodeURIComponent(subject.id)}`);
      setSubjects((prev) => prev.filter((s) => s.id !== subject.id));
      toast.success(`${subject.name} deleted`);
    } catch (err) {
      toast.error(serverMessage(err, 'delete'));
      throw err;
    }
  }

  if (!principalMode) {
    return <PrincipalOnly title="Subjects" what="Managing subjects" />;
  }

  const columns = 5;
  const filtersApplied = search !== '' || departmentFilter !== ALL;

  return (
    <>
      <PageHeader
        title="Subjects"
        description="What this institution teaches. Teachers and timetable slots point at these."
        actions={
          <Button onClick={() => setDialog({ editing: null })}>
            <Plus />
            Add subject
          </Button>
        }
      />

      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search by name or code" />
        <Select value={departmentFilter} onValueChange={setDepartmentFilter}>
          <SelectTrigger className="w-48" aria-label="Filter by department">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All departments</SelectItem>
            <SelectItem value={NONE}>No department</SelectItem>
            {departments.map((d) => (
              <SelectItem key={d.id} value={d.id}>
                {d.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="ghost" size="icon" onClick={() => void load()} aria-label="Refresh" className="ml-auto">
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
                <TableHead className="pl-4">Name</TableHead>
                <TableHead className="hidden sm:table-cell">Code</TableHead>
                <TableHead>Department</TableHead>
                <TableHead className="hidden md:table-cell">Teachers</TableHead>
                <TableHead className="w-12 pr-4" aria-label="Actions" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableLoadingRows columns={columns} rows={5} />
              ) : filtered.length === 0 ? (
                subjects.length === 0 ? (
                  <TableEmptyRow
                    columns={columns}
                    title="No subjects yet"
                    description="Add the subjects you teach. Then assign teachers to them and put them on the timetable."
                    action={
                      <Button variant="outline" onClick={() => setDialog({ editing: null })}>
                        <BookOpen />
                        Add subject
                      </Button>
                    }
                  />
                ) : (
                  <TableEmptyRow
                    columns={columns}
                    title="No subjects match"
                    description="Try a different name, or clear the department filter."
                    action={
                      <Button
                        variant="ghost"
                        onClick={() => {
                          setSearch('');
                          setDepartmentFilter(ALL);
                        }}
                      >
                        Clear filters
                      </Button>
                    }
                  />
                )
              ) : (
                filtered.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="pl-4">
                      <p className="font-medium">{s.name}</p>
                      {s.code && <p className="font-mono text-xs text-muted-foreground sm:hidden">{s.code}</p>}
                    </TableCell>
                    <TableCell className="hidden font-mono text-xs text-muted-foreground sm:table-cell">
                      {s.code ?? '—'}
                    </TableCell>
                    <TableCell>
                      {s.department ? (
                        s.department.name
                      ) : (
                        <span className="text-muted-foreground">Unassigned</span>
                      )}
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <NameList items={s.teachers} />
                    </TableCell>
                    <TableCell className="pr-4 text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${s.name}`}>
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => setDialog({ editing: s })}>
                            <Pencil />
                            Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem variant="destructive" onSelect={() => setToDelete(s)}>
                            <Trash2 />
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableFrame>
      )}

      {!loading && !error && filtered.length > 0 && (
        <p className="mt-3 text-xs text-muted-foreground">
          {filtersApplied
            ? `${pluralize(filtered.length, 'subject')} of ${formatNumber(subjects.length)}`
            : pluralize(subjects.length, 'subject')}
        </p>
      )}

      <SubjectDialog
        open={dialog !== null}
        onOpenChange={(o) => !o && setDialog(null)}
        editing={dialog?.editing ?? null}
        departments={departments}
        onSaved={(saved) =>
          setSubjects((prev) =>
            prev.some((s) => s.id === saved.id)
              ? prev.map((s) => (s.id === saved.id ? saved : s))
              : [...prev, saved].sort((a, b) => a.name.localeCompare(b.name))
          )
        }
      />

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={`Delete ${toDelete?.name}?`}
        description={
          toDelete && toDelete.teachers.length > 0
            ? `It is removed from ${pluralize(
                toDelete.teachers.length,
                'teacher'
              )} and from any timetable slot that uses it. Exams and questions already written keep their marks.`
            : 'It is removed from any timetable slot that uses it. Exams and questions already written keep their marks.'
        }
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (toDelete) await remove(toDelete);
        }}
      />
    </>
  );
}
