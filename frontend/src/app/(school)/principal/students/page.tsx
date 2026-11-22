'use client';

import * as React from 'react';
import { KeyRound, MoreHorizontal, Plus, RotateCw, UserMinus, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { TableEmptyRow, TableFrame, TableLoadingRows } from '@/components/app/data-table';
import { Meter } from '@/components/app/meter';
import { PageHeader } from '@/components/app/page-header';
import { StatStrip } from '@/components/app/stat-strip';
import { ErrorState, StatSkeleton } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { SearchInput, Toolbar } from '@/components/app/toolbar';
import { PersonCell, PrincipalOnly, serverMessage } from '@/components/school/people/people-shared';
import { ResendCredentialsDialog } from '@/components/school/people/resend-credentials-dialog';
import { StudentAddDialog } from '@/components/school/people/student-add-dialog';
import { StudentDetailSheet } from '@/components/school/people/student-detail-sheet';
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
import { formatNumber, formatPercent, pluralize } from '@/lib/format';

type ClassLite = { id: string; name: string };
type StudentRow = {
  id: string;
  name: string;
  email: string;
  username: string | null;
  isActive: boolean;
  status: string;
  createdAt: string;
  class: ClassLite | null;
  attendance: { present: number; total: number; percent: number | null };
};

const ALL = '__all__';
const NONE = '__none__';

export default function PrincipalStudentsPage() {
  const { principalMode } = useSchool();

  const [students, setStudents] = React.useState<StudentRow[]>([]);
  const [classes, setClasses] = React.useState<ClassLite[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);
  const [search, setSearch] = React.useState('');
  const [classFilter, setClassFilter] = React.useState(ALL);
  const [statusFilter, setStatusFilter] = React.useState(ALL);
  const [addOpen, setAddOpen] = React.useState(false);
  const [detailOf, setDetailOf] = React.useState<StudentRow | null>(null);
  const [toToggle, setToToggle] = React.useState<StudentRow | null>(null);
  const [toResend, setToResend] = React.useState<StudentRow | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [studentData, classData] = await Promise.all([
        api.get<StudentRow[]>('/api/principal/students'),
        api.get<{ id: string; name: string }[]>('/api/classes'),
      ]);
      setStudents(Array.isArray(studentData) ? studentData : []);
      setClasses((Array.isArray(classData) ? classData : []).map((c) => ({ id: c.id, name: c.name })));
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
    return students.filter((s) => {
      const matchText = !q || `${s.name} ${s.email} ${s.id}`.toLowerCase().includes(q);
      const matchClass =
        classFilter === ALL || (classFilter === NONE ? !s.class : s.class?.id === classFilter);
      const matchStatus =
        statusFilter === ALL || (statusFilter === 'active' ? s.isActive : !s.isActive);
      return matchText && matchClass && matchStatus;
    });
  }, [students, search, classFilter, statusFilter]);

  const stats = React.useMemo(() => {
    const active = students.filter((s) => s.isActive).length;
    const unassigned = students.filter((s) => !s.class).length;
    const withRecords = students.filter((s) => s.attendance.percent !== null);
    const atRisk = withRecords.filter((s) => (s.attendance.percent as number) < 75).length;
    return { active, unassigned, withRecords: withRecords.length, atRisk };
  }, [students]);

  async function toggleActive(student: StudentRow) {
    try {
      const updated = await api.patch<{ id: string; isActive: boolean; status: string }>(
        '/api/principal/students/update',
        { studentId: student.id, action: 'toggle_status', isActive: !student.isActive }
      );
      setStudents((prev) =>
        prev.map((s) => (s.id === student.id ? { ...s, isActive: updated.isActive, status: updated.status } : s))
      );
      toast.success(
        updated.isActive ? `${student.name} can sign in again` : `${student.name} is deactivated`
      );
    } catch (err) {
      toast.error(serverMessage(err, 'update'));
      throw err;
    }
  }

  async function assignClass(student: StudentRow, nextClassId: string) {
    const classId = nextClassId === NONE ? null : nextClassId;
    const previous = student.class;
    const klass = classes.find((c) => c.id === classId) ?? null;
    setStudents((prev) => prev.map((s) => (s.id === student.id ? { ...s, class: klass } : s)));
    try {
      await api.patch('/api/principal/students/update', {
        studentId: student.id,
        action: 'transfer_class',
        targetClassId: classId,
      });
      toast.success(klass ? `${student.name} moved to ${klass.name}` : `${student.name} removed from class`);
    } catch (err) {
      setStudents((prev) => prev.map((s) => (s.id === student.id ? { ...s, class: previous } : s)));
      toast.error(serverMessage(err, 'update'));
    }
  }

  if (!principalMode) {
    return <PrincipalOnly title="Students" what="The student register" />;
  }

  const columns = 5;
  const filtersApplied = search !== '' || classFilter !== ALL || statusFilter !== ALL;

  return (
    <>
      <PageHeader
        title="Students"
        description="Everyone enrolled in this workspace, their class and their attendance."
        actions={
          <Button onClick={() => setAddOpen(true)}>
            <Plus />
            Add student
          </Button>
        }
      />

      <div className="space-y-6">
        {loading ? (
          <StatSkeleton />
        ) : error ? null : (
          <StatStrip
            stats={[
              { label: 'Students', value: formatNumber(students.length) },
              { label: 'Active', value: formatNumber(stats.active), hint: `${students.length - stats.active} deactivated` },
              { label: 'No class', value: formatNumber(stats.unassigned), hint: 'Assign a class to see them in a roster' },
              {
                label: 'Attendance below 75%',
                value: formatNumber(stats.atRisk),
                hint: stats.withRecords ? `of ${pluralize(stats.withRecords, 'student')} with records` : 'No attendance marked yet',
                trend: stats.atRisk > 0 ? 'down' : 'flat',
              },
            ]}
          />
        )}

        <div>
          <Toolbar>
            <SearchInput value={search} onChange={setSearch} placeholder="Search by name, email or ID" />
            <Select value={classFilter} onValueChange={setClassFilter}>
              <SelectTrigger className="w-40" aria-label="Filter by class">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All classes</SelectItem>
                <SelectItem value={NONE}>No class</SelectItem>
                {classes.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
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
                    <TableHead>Class</TableHead>
                    <TableHead className="hidden w-40 md:table-cell">Attendance</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-12 pr-4" aria-label="Actions" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableLoadingRows columns={columns} />
                  ) : filtered.length === 0 ? (
                    students.length === 0 ? (
                      <TableEmptyRow
                        columns={columns}
                        title="No students yet"
                        description="Add students one at a time, or link an account that already uses EDUsphere. They appear here with their class and attendance."
                        action={
                          <Button variant="outline" onClick={() => setAddOpen(true)}>
                            <UserPlus />
                            Add student
                          </Button>
                        }
                      />
                    ) : (
                      <TableEmptyRow
                        columns={columns}
                        title="No students match"
                        description="Try a different name, or clear the filters."
                        action={
                          <Button
                            variant="ghost"
                            onClick={() => {
                              setSearch('');
                              setClassFilter(ALL);
                              setStatusFilter(ALL);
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
                          <button
                            type="button"
                            onClick={() => setDetailOf(s)}
                            className="block max-w-full text-left outline-none focus-visible:underline"
                          >
                            <PersonCell name={s.name} secondary={s.email} />
                          </button>
                        </TableCell>
                        <TableCell>
                          <Select value={s.class?.id ?? NONE} onValueChange={(v) => void assignClass(s, v)}>
                            <SelectTrigger
                              size="sm"
                              className="h-7 w-36 border-transparent bg-transparent px-2 shadow-none hover:border-border dark:bg-transparent"
                              aria-label={`Class for ${s.name}`}
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value={NONE}>Unassigned</SelectItem>
                              {classes.map((c) => (
                                <SelectItem key={c.id} value={c.id}>
                                  {c.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell className="hidden md:table-cell">
                          {s.attendance.percent === null ? (
                            <span className="text-xs text-muted-foreground">Not marked yet</span>
                          ) : (
                            <div className="space-y-1.5">
                              <div className="flex items-baseline justify-between gap-2 text-xs">
                                <span className="tabular">{formatPercent(s.attendance.percent, 0)}</span>
                                <span className="text-muted-foreground tabular">
                                  {s.attendance.present}/{s.attendance.total}
                                </span>
                              </div>
                              <Meter
                                value={s.attendance.percent}
                                toneByValue={{ danger: 60, warning: 75 }}
                                size="xs"
                                label={`Attendance for ${s.name}`}
                              />
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={s.isActive ? 'active' : 'inactive'} />
                        </TableCell>
                        <TableCell className="pr-4 text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${s.name}`}>
                                <MoreHorizontal />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onSelect={() => setDetailOf(s)}>View student</DropdownMenuItem>
                              <DropdownMenuItem onSelect={() => setToResend(s)}>
                                <KeyRound />
                                Resend credentials
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                variant={s.isActive ? 'destructive' : 'default'}
                                onSelect={() => setToToggle(s)}
                              >
                                {s.isActive ? <UserMinus /> : <UserPlus />}
                                {s.isActive ? 'Deactivate' : 'Reactivate'}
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
                ? `${pluralize(filtered.length, 'student')} of ${formatNumber(students.length)}`
                : pluralize(students.length, 'student')}
            </p>
          )}
        </div>
      </div>

      <StudentAddDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        classes={classes}
        onAdded={() => void load()}
      />

      <StudentDetailSheet
        studentId={detailOf?.id ?? null}
        studentName={detailOf?.name ?? ''}
        open={detailOf !== null}
        onOpenChange={(o) => !o && setDetailOf(null)}
        onSaved={(updated) =>
          setStudents((prev) =>
            prev.map((s) => (s.id === updated.id ? { ...s, name: updated.name, email: updated.email } : s))
          )
        }
      />

      <ResendCredentialsDialog
        person={toResend}
        open={toResend !== null}
        onOpenChange={(o) => !o && setToResend(null)}
        what="student"
      />

      <ConfirmDialog
        open={toToggle !== null}
        onOpenChange={(o) => !o && setToToggle(null)}
        title={toToggle?.isActive ? `Deactivate ${toToggle?.name}?` : `Reactivate ${toToggle?.name}?`}
        description={
          toToggle?.isActive
            ? 'They won’t be able to sign in or take exams until you reactivate them. Their results and history stay.'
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
