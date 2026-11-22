'use client';

import * as React from 'react';
import { KeyRound, MoreHorizontal, Plus, RotateCw, Sliders, UserMinus, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { TableEmptyRow, TableFrame, TableLoadingRows } from '@/components/app/data-table';
import { PageHeader } from '@/components/app/page-header';
import { StatStrip } from '@/components/app/stat-strip';
import { ErrorState, StatSkeleton } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { SearchInput, Toolbar } from '@/components/app/toolbar';
import {
  NameList,
  PersonCell,
  PrincipalOnly,
  serverMessage,
  type Option,
} from '@/components/school/people/people-shared';
import { ResendCredentialsDialog } from '@/components/school/people/resend-credentials-dialog';
import { TeacherAddDialog } from '@/components/school/people/teacher-add-dialog';
import { TeacherDetailSheet, type TeacherRow } from '@/components/school/people/teacher-detail-sheet';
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

export default function PrincipalTeachersPage() {
  const { principalMode } = useSchool();

  const [teachers, setTeachers] = React.useState<TeacherRow[]>([]);
  const [classes, setClasses] = React.useState<Option[]>([]);
  const [subjects, setSubjects] = React.useState<Option[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);
  const [search, setSearch] = React.useState('');
  const [subjectFilter, setSubjectFilter] = React.useState(ALL);
  const [statusFilter, setStatusFilter] = React.useState(ALL);
  const [addOpen, setAddOpen] = React.useState(false);
  const [sheet, setSheet] = React.useState<{ teacher: TeacherRow; mode: 'view' | 'assignments' } | null>(null);
  const [toToggle, setToToggle] = React.useState<TeacherRow | null>(null);
  const [toResend, setToResend] = React.useState<TeacherRow | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [teacherData, classData, subjectData] = await Promise.all([
        api.get<TeacherRow[]>('/api/principal/teachers'),
        api.get<{ id: string; name: string }[]>('/api/classes'),
        api.get<{ id: string; name: string }[]>('/api/principal/subjects'),
      ]);
      setTeachers(Array.isArray(teacherData) ? teacherData : []);
      setClasses((Array.isArray(classData) ? classData : []).map((c) => ({ id: c.id, name: c.name })));
      setSubjects((Array.isArray(subjectData) ? subjectData : []).map((s) => ({ id: s.id, name: s.name })));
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
    return teachers.filter((t) => {
      const matchText = !q || `${t.name} ${t.email}`.toLowerCase().includes(q);
      const matchSubject =
        subjectFilter === ALL ||
        (subjectFilter === NONE
          ? t.subjects.length === 0
          : t.subjects.some((s) => s.id === subjectFilter));
      const matchStatus = statusFilter === ALL || (statusFilter === 'active' ? t.isActive : !t.isActive);
      return matchText && matchSubject && matchStatus;
    });
  }, [teachers, search, subjectFilter, statusFilter]);

  const stats = React.useMemo(
    () => ({
      active: teachers.filter((t) => t.isActive).length,
      noSubject: teachers.filter((t) => t.subjects.length === 0).length,
      noClass: teachers.filter((t) => t.classes.length === 0).length,
    }),
    [teachers]
  );

  function replaceTeacher(next: TeacherRow) {
    setTeachers((prev) => prev.map((t) => (t.id === next.id ? next : t)));
    // Back to the detail view after a save, even when the sheet was opened
    // straight into the assignment editor.
    setSheet((prev) => (prev && prev.teacher.id === next.id ? { teacher: next, mode: 'view' } : prev));
  }

  async function toggleActive(teacher: TeacherRow) {
    try {
      const updated = await api.patch<{ id: string; isActive: boolean; status: string }>(
        '/api/principal/teachers/update',
        { teacherId: teacher.id, action: 'toggle_status', isActive: !teacher.isActive }
      );
      replaceTeacher({ ...teacher, isActive: updated.isActive, status: updated.status });
      toast.success(updated.isActive ? `${teacher.name} can sign in again` : `${teacher.name} is deactivated`);
    } catch (err) {
      toast.error(serverMessage(err, 'update'));
      throw err;
    }
  }

  if (!principalMode) {
    return <PrincipalOnly title="Teachers" what="The teacher register" />;
  }

  const columns = 6;
  const filtersApplied = search !== '' || subjectFilter !== ALL || statusFilter !== ALL;

  return (
    <>
      <PageHeader
        title="Teachers"
        description="Who teaches here, what they teach, and which classes they can see."
        actions={
          <Button onClick={() => setAddOpen(true)}>
            <Plus />
            Add teacher
          </Button>
        }
      />

      <div className="space-y-6">
        {loading ? (
          <StatSkeleton />
        ) : error ? null : (
          <StatStrip
            stats={[
              { label: 'Teachers', value: formatNumber(teachers.length) },
              {
                label: 'Active',
                value: formatNumber(stats.active),
                hint: `${teachers.length - stats.active} deactivated`,
              },
              {
                label: 'Without a subject',
                value: formatNumber(stats.noSubject),
                hint: 'They cannot be put on a timetable',
                trend: stats.noSubject > 0 ? 'down' : 'flat',
              },
              {
                label: 'Without a class',
                value: formatNumber(stats.noClass),
                hint: 'They see no roster yet',
                trend: stats.noClass > 0 ? 'down' : 'flat',
              },
            ]}
          />
        )}

        <div>
          <Toolbar>
            <SearchInput value={search} onChange={setSearch} placeholder="Search by name or email" />
            <Select value={subjectFilter} onValueChange={setSubjectFilter}>
              <SelectTrigger className="w-44" aria-label="Filter by subject">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All subjects</SelectItem>
                <SelectItem value={NONE}>No subject</SelectItem>
                {subjects.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-32" aria-label="Filter by status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>Any status</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Deactivated</SelectItem>
              </SelectContent>
            </Select>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => void load()}
              aria-label="Refresh"
              className="ml-auto"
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
                    <TableHead className="pl-4">Name</TableHead>
                    <TableHead className="hidden sm:table-cell">Subjects</TableHead>
                    <TableHead className="hidden md:table-cell">Classes</TableHead>
                    <TableHead className="hidden lg:table-cell">Created</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-12 pr-4" aria-label="Actions" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableLoadingRows columns={columns} />
                  ) : filtered.length === 0 ? (
                    teachers.length === 0 ? (
                      <TableEmptyRow
                        columns={columns}
                        title="No teachers yet"
                        description="Add a teacher to give them a sign-in, then assign the subjects and classes they teach."
                        action={
                          <Button variant="outline" onClick={() => setAddOpen(true)}>
                            <UserPlus />
                            Add teacher
                          </Button>
                        }
                      />
                    ) : (
                      <TableEmptyRow
                        columns={columns}
                        title="No teachers match"
                        description="Try a different name, or clear the filters."
                        action={
                          <Button
                            variant="ghost"
                            onClick={() => {
                              setSearch('');
                              setSubjectFilter(ALL);
                              setStatusFilter(ALL);
                            }}
                          >
                            Clear filters
                          </Button>
                        }
                      />
                    )
                  ) : (
                    filtered.map((t) => (
                      <TableRow key={t.id}>
                        <TableCell className="pl-4">
                          <button
                            type="button"
                            onClick={() => setSheet({ teacher: t, mode: 'view' })}
                            className="block max-w-full text-left outline-none focus-visible:underline"
                          >
                            <PersonCell name={t.name} secondary={t.email} />
                          </button>
                          {t.subjects.length > 0 && (
                            <div className="mt-1.5 sm:hidden">
                              <NameList items={t.subjects} />
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="hidden sm:table-cell">
                          <NameList items={t.subjects} />
                        </TableCell>
                        <TableCell className="hidden md:table-cell">
                          <NameList items={t.classes} />
                        </TableCell>
                        <TableCell className="hidden text-xs text-muted-foreground tabular lg:table-cell">
                          {pluralize(t.examsCreated, 'exam')}
                          <br />
                          {pluralize(t.assignmentsCreated, 'assignment')}
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={t.isActive ? 'active' : 'inactive'} />
                        </TableCell>
                        <TableCell className="pr-4 text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${t.name}`}>
                                <MoreHorizontal />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onSelect={() => setSheet({ teacher: t, mode: 'view' })}>
                                View teacher
                              </DropdownMenuItem>
                              <DropdownMenuItem onSelect={() => setSheet({ teacher: t, mode: 'assignments' })}>
                                <Sliders />
                                Edit assignments
                              </DropdownMenuItem>
                              <DropdownMenuItem onSelect={() => setToResend(t)}>
                                <KeyRound />
                                Resend credentials
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                variant={t.isActive ? 'destructive' : 'default'}
                                onSelect={() => setToToggle(t)}
                              >
                                {t.isActive ? <UserMinus /> : <UserPlus />}
                                {t.isActive ? 'Deactivate' : 'Reactivate'}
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
                ? `${pluralize(filtered.length, 'teacher')} of ${formatNumber(teachers.length)}`
                : pluralize(teachers.length, 'teacher')}
            </p>
          )}
        </div>
      </div>

      <TeacherAddDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        classes={classes}
        subjects={subjects}
        onAdded={() => void load()}
      />

      <TeacherDetailSheet
        teacher={sheet?.teacher ?? null}
        initialMode={sheet?.mode ?? 'view'}
        open={sheet !== null}
        onOpenChange={(o) => !o && setSheet(null)}
        classes={classes}
        subjects={subjects}
        onSaved={replaceTeacher}
      />

      <ResendCredentialsDialog
        person={toResend}
        open={toResend !== null}
        onOpenChange={(o) => !o && setToResend(null)}
        what="teacher"
      />

      <ConfirmDialog
        open={toToggle !== null}
        onOpenChange={(o) => !o && setToToggle(null)}
        title={toToggle?.isActive ? `Deactivate ${toToggle?.name}?` : `Reactivate ${toToggle?.name}?`}
        description={
          toToggle?.isActive
            ? 'They won’t be able to sign in until you reactivate them. Their classes, exams and material stay as they are.'
            : 'They’ll be able to sign in again with their existing password.'
        }
        confirmLabel={toToggle?.isActive ? 'Deactivate' : 'Reactivate'}
        destructive={toToggle?.isActive}
        onConfirm={async () => {
          if (toToggle) await toggleActive(toToggle);
        }}
      />
    </>
  );
}
