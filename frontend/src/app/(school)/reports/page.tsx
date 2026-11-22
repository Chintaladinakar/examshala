'use client';

import * as React from 'react';
import { ArrowLeft, ChevronRight, Download, Printer, RotateCw, Users } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { toast } from 'sonner';
import { TableEmptyRow, TableFrame, TableLoadingRows } from '@/components/app/data-table';
import { Meter } from '@/components/app/meter';
import { PageHeader } from '@/components/app/page-header';
import { Panel } from '@/components/app/panel';
import { StatStrip } from '@/components/app/stat-strip';
import { EmptyState, ErrorState, StatSkeleton } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { SearchInput, Toolbar } from '@/components/app/toolbar';
import { NameList, PersonCell } from '@/components/school/people/people-shared';
import { ReportCard } from '@/components/school/reports/report-card';
import { ReportPrintStyles, printReport } from '@/components/school/reports/print-view';
import {
  bandCounts,
  downloadCsv,
  isDirectory,
  todayStamp,
  type ReportCardData,
  type ReportsDirectory,
  type ReportsResponse,
  type StudentDirectoryRow,
  type TeacherDirectoryRow,
} from '@/components/school/reports/report-model';
import { useSchool } from '@/components/shell/school-shell';
import { Button } from '@/components/ui/button';
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '@/lib/api';
import { serverErrorMessage } from '@/lib/error-handler';
import { useUserStore } from '@/store/useUserStore';
import { formatNumber, formatPercent, pluralize } from '@/lib/format';
import { cn } from '@/lib/utils';

const ALL = '__all__';
const NO_CLASS = '__none__';

type ReportKind = 'students' | 'teachers';

type Selection = { id: string; name: string };

const distributionConfig = {
  count: { label: 'Students', color: 'var(--chart-1)' },
} satisfies ChartConfig;

/**
 * Reports. The left list chooses the report; each one filters real rows from
 * GET /api/reports and can be exported as CSV. Opening a person swaps the
 * screen for their own report card, which the same endpoint returns.
 */
export default function ReportsPage() {
  const { principalMode, teachingMode, name: ownName } = useSchool();
  // Identity only, never for gating: the report card endpoint needs a user id.
  const ownId = useUserStore((state) => state.user?.id);

  const [directory, setDirectory] = React.useState<ReportsDirectory | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState<unknown>(null);

  const [report, setReport] = React.useState<ReportKind>('students');
  const [search, setSearch] = React.useState('');
  const [classFilter, setClassFilter] = React.useState(ALL);

  const [selected, setSelected] = React.useState<Selection | null>(null);
  const [card, setCard] = React.useState<ReportCardData | null>(null);
  const [cardLoading, setCardLoading] = React.useState(false);
  const [cardError, setCardError] = React.useState<unknown>(null);

  const loadDirectory = React.useCallback(async (keepData: boolean) => {
    if (keepData) setRefreshing(true);
    else setLoading(true);
    try {
      const data = await api.get<ReportsResponse>('/api/reports');
      if (data && isDirectory(data)) {
        setDirectory(data);
        setError(null);
      } else {
        // The endpoint only answers with a directory for teachers and
        // principals; anything else means this account cannot read reports.
        setDirectory(null);
        setError(new Error('UNEXPECTED_SHAPE'));
      }
    } catch (err) {
      if (keepData) toast.error(serverErrorMessage(err, 'load'));
      else setError(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  React.useEffect(() => {
    void loadDirectory(false);
  }, [loadDirectory]);

  // Teaching mode has no teacher directory to read.
  React.useEffect(() => {
    if (!principalMode && report === 'teachers') setReport('students');
  }, [principalMode, report]);

  const openReport = React.useCallback(async (person: Selection) => {
    setSelected(person);
    setCard(null);
    setCardError(null);
    setCardLoading(true);
    try {
      const data = await api.get<ReportsResponse>(`/api/reports?studentId=${encodeURIComponent(person.id)}`);
      if (data && !isDirectory(data)) setCard(data);
      else setCardError(new Error('UNEXPECTED_SHAPE'));
    } catch (err) {
      setCardError(err);
    } finally {
      setCardLoading(false);
    }
  }, []);

  const students = React.useMemo(() => directory?.students ?? [], [directory]);
  const teachers = React.useMemo(() => directory?.tutors ?? [], [directory]);

  const classes = React.useMemo(() => {
    const seen = new Map<string, string>();
    for (const student of students) if (student.class) seen.set(student.class.id, student.class.name);
    return [...seen.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [students]);

  const filteredStudents = React.useMemo(() => {
    const query = search.trim().toLowerCase();
    return students.filter((student) => {
      const matchesText = !query || `${student.name} ${student.email}`.toLowerCase().includes(query);
      const matchesClass =
        classFilter === ALL ||
        (classFilter === NO_CLASS ? student.class === null : student.class?.id === classFilter);
      return matchesText && matchesClass;
    });
  }, [students, search, classFilter]);

  const filteredTeachers = React.useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return teachers;
    return teachers.filter((teacher) => `${teacher.name} ${teacher.email}`.toLowerCase().includes(query));
  }, [teachers, search]);

  const distribution = React.useMemo(() => {
    const scored = filteredStudents.filter((student) => student.avgScore !== null);
    return { scored: scored.length, data: bandCounts(scored.map((student) => student.avgScore as number)) };
  }, [filteredStudents]);

  const filtersActive = search.trim() !== '' || classFilter !== ALL;

  function clearFilters() {
    setSearch('');
    setClassFilter(ALL);
  }

  function closeReport() {
    setSelected(null);
    setCard(null);
    setCardError(null);
  }

  function exportCurrent() {
    if (report === 'teachers') {
      downloadCsv(`teacher-attendance-${todayStamp()}.csv`, [
        ['Teacher', 'Email', 'Classes', 'Attendance %', 'Status'],
        ...filteredTeachers.map((teacher) => [
          teacher.name,
          teacher.email,
          teacher.classes.map((klass) => klass.name).join('; '),
          teacher.attendanceRate,
          teacher.isActive ? 'active' : 'inactive',
        ]),
      ]);
      return;
    }
    downloadCsv(`student-performance-${todayStamp()}.csv`, [
      ['Student', 'Email', 'Class', 'Attendance %', 'Average score %', 'Status'],
      ...filteredStudents.map((student) => [
        student.name,
        student.email,
        student.class?.name ?? '',
        student.attendanceRate,
        student.avgScore,
        student.isActive ? 'active' : 'inactive',
      ]),
    ]);
  }

  /* ---------------------------------------------------------------- report */

  if (selected) {
    return (
      <div data-print-root>
        <ReportPrintStyles />
        <PageHeader
          title={selected.name}
          description={
            card
              ? card.isTutor
                ? 'Own attendance, and the results of the classes they teach.'
                : `Transcript and attendance${card.classes.length > 0 ? ` · ${card.classes.map((klass) => klass.name).join(', ')}` : ''}`
              : 'Report card'
          }
          actions={
            <span data-print-hide className="flex flex-wrap items-center gap-2">
              <Button variant="outline" type="button" onClick={closeReport}>
                <ArrowLeft />
                Back to reports
              </Button>
              <Button
                variant="outline"
                type="button"
                onClick={printReport}
                disabled={cardLoading || !card}
              >
                <Printer />
                Print
              </Button>
              <Button
                variant="ghost"
                size="icon"
                type="button"
                aria-label="Reload this report"
                onClick={() => void openReport(selected)}
                disabled={cardLoading}
              >
                <RotateCw className={cardLoading ? 'animate-spin' : undefined} />
              </Button>
            </span>
          }
        />

        {cardLoading ? (
          <div className="space-y-6">
            <StatSkeleton />
            <Panel>
              <Skeleton className="h-48 w-full" />
            </Panel>
            <Panel flush>
              <TableLoadingRowsPanel columns={5} />
            </Panel>
          </div>
        ) : cardError ? (
          <Panel>
            <ErrorState
              error={cardError}
              title="This report didn’t load"
              onRetry={() => void openReport(selected)}
            />
          </Panel>
        ) : card ? (
          <ReportCard data={card} />
        ) : null}
      </div>
    );
  }

  /* ------------------------------------------------------------- directory */

  const reportOptions: { key: ReportKind; label: string; hint: string }[] = [
    {
      key: 'students',
      label: 'Student performance',
      hint: loading ? 'Attendance and marks' : pluralize(students.length, 'student'),
    },
    ...(principalMode
      ? [
          {
            key: 'teachers' as ReportKind,
            label: 'Teacher attendance',
            hint: loading ? 'Days attended' : pluralize(teachers.length, 'teacher'),
          },
        ]
      : []),
  ];

  const columns = report === 'teachers' ? 5 : 6;

  const printedTitle =
    report === 'teachers'
      ? `Teacher attendance — ${pluralize(filteredTeachers.length, 'teacher')}`
      : `Student performance — ${pluralize(filteredStudents.length, 'student')}${
          classFilter === ALL
            ? ''
            : classFilter === NO_CLASS
              ? ', no class'
              : `, ${classes.find((klass) => klass.id === classFilter)?.name ?? ''}`
        }${search.trim() ? `, matching “${search.trim()}”` : ''}`;

  return (
    <div data-print-root>
      <ReportPrintStyles />
      <PageHeader
        title="Reports"
        description={
          principalMode
            ? 'Attendance and marks across the institution, and a report card for anyone in it.'
            : 'Attendance and marks for the students in your classes.'
        }
        actions={
          <span data-print-hide className="flex flex-wrap items-center gap-2">
            {teachingMode && ownId && (
              <Button
                variant="outline"
                type="button"
                onClick={() => void openReport({ id: ownId, name: ownName || 'My report' })}
              >
                My teaching report
              </Button>
            )}
            <Button variant="outline" type="button" onClick={exportCurrent} disabled={loading || !!error}>
              <Download />
              Export CSV
            </Button>
            <Button variant="outline" type="button" onClick={printReport} disabled={loading || !!error}>
              <Printer />
              Print
            </Button>
            <Button
              variant="ghost"
              size="icon"
              type="button"
              aria-label="Refresh"
              onClick={() => void loadDirectory(true)}
              disabled={loading || refreshing}
            >
              <RotateCw className={refreshing ? 'animate-spin' : undefined} />
            </Button>
          </span>
        }
      />

      {/* On paper the sidebar list and the filter controls are gone, so the
          sheet has to say which report this is and what it was narrowed to. */}
      {!loading && !error && (
        <p className="hidden text-sm text-muted-foreground print:block">{printedTitle}</p>
      )}

      {error && !directory ? (
        <Panel>
          <ErrorState error={error} title="Reports didn’t load" onRetry={() => void loadDirectory(false)} />
        </Panel>
      ) : (
        // `print:block`: on paper the report list is hidden, and a two-column
        // grid would leave the table in the 13.5rem column meant for it.
        <div className="grid gap-6 lg:grid-cols-[13.5rem_minmax(0,1fr)] print:block">
          <nav
            aria-label="Reports"
            data-print-hide
            className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 lg:flex-col lg:overflow-visible lg:pb-0"
          >
            {reportOptions.map((option) => {
              const active = option.key === report;
              return (
                <button
                  key={option.key}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => {
                    setReport(option.key);
                    setSearch('');
                    setClassFilter(ALL);
                  }}
                  className={cn(
                    'flex shrink-0 items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring lg:w-full',
                    active ? 'bg-muted text-foreground' : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground'
                  )}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{option.label}</span>
                    <span className="block truncate text-xs text-muted-foreground">{option.hint}</span>
                  </span>
                  <ChevronRight
                    className={cn('hidden size-3.5 shrink-0 lg:block', active ? 'opacity-100' : 'opacity-0')}
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </nav>

          <div className="min-w-0 space-y-6">
            {loading ? (
              <StatSkeleton count={principalMode ? 6 : 4} />
            ) : (
              <StatStrip
                stats={
                  principalMode
                    ? [
                        { label: 'Students', value: formatNumber(directory?.stats.totalStudents ?? 0) },
                        { label: 'Active', value: formatNumber(directory?.stats.activeStudents ?? 0) },
                        {
                          label: 'Student attendance',
                          value: formatPercent(directory?.stats.avgWorkspaceAttendance ?? null),
                          hint: 'Late counts as attended',
                        },
                        { label: 'Average score', value: formatPercent(directory?.stats.avgWorkspaceScore ?? null) },
                        { label: 'Teachers', value: formatNumber(directory?.stats.totalTutors ?? 0) },
                        {
                          label: 'Teacher attendance',
                          value: formatPercent(directory?.stats.avgTutorAttendance ?? null),
                        },
                      ]
                    : [
                        { label: 'Students', value: formatNumber(directory?.stats.totalStudents ?? 0) },
                        { label: 'Active', value: formatNumber(directory?.stats.activeStudents ?? 0) },
                        {
                          label: 'Attendance',
                          value: formatPercent(directory?.stats.avgWorkspaceAttendance ?? null),
                          hint: 'Late counts as attended',
                        },
                        { label: 'Average score', value: formatPercent(directory?.stats.avgWorkspaceScore ?? null) },
                      ]
                }
              />
            )}

            <Toolbar className="print:hidden">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder={report === 'teachers' ? 'Search teachers' : 'Search students'}
              />
              {report === 'students' && classes.length > 0 && (
                <Select value={classFilter} onValueChange={setClassFilter}>
                  <SelectTrigger className="w-44" aria-label="Filter by class">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>All classes</SelectItem>
                    <SelectItem value={NO_CLASS}>No class</SelectItem>
                    {classes.map((klass) => (
                      <SelectItem key={klass.id} value={klass.id}>
                        {klass.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              {filtersActive && (
                <Button variant="ghost" type="button" onClick={clearFilters}>
                  Clear filters
                </Button>
              )}
            </Toolbar>

            {report === 'students' && (
              <Panel
                title="Average score distribution"
                description={
                  loading
                    ? undefined
                    : distribution.scored > 0
                      ? `${pluralize(distribution.scored, 'student')} with at least one marked result.`
                      : undefined
                }
                flush={!loading && distribution.scored === 0}
              >
                {loading ? (
                  <Skeleton className="h-44 w-full" />
                ) : distribution.scored === 0 ? (
                  <EmptyState
                    icon={Users}
                    title="No marked results yet"
                    description="Once exams are marked, this shows how many students sit in each score band."
                  />
                ) : (
                  <ChartContainer config={distributionConfig} className="aspect-auto h-44 w-full">
                    <BarChart data={distribution.data} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
                      <CartesianGrid vertical={false} />
                      <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} />
                      <YAxis allowDecimals={false} width={24} tickLine={false} axisLine={false} />
                      <ChartTooltip cursor={false} content={<ChartTooltipContent indicator="line" />} />
                      <Bar dataKey="count" fill="var(--color-count)" radius={[4, 4, 0, 0]} maxBarSize={64} />
                    </BarChart>
                  </ChartContainer>
                )}
              </Panel>
            )}

            <TableFrame>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="pl-4">{report === 'teachers' ? 'Teacher' : 'Student'}</TableHead>
                    <TableHead className="hidden md:table-cell">
                      {report === 'teachers' ? 'Classes' : 'Class'}
                    </TableHead>
                    <TableHead className="w-44">Attendance</TableHead>
                    {report === 'students' && <TableHead className="text-right">Average score</TableHead>}
                    <TableHead>Status</TableHead>
                    <TableHead className="w-12 pr-4 print:hidden" aria-label="Open report" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableLoadingRows columns={columns} />
                  ) : report === 'teachers' ? (
                    filteredTeachers.length === 0 ? (
                      <TableEmptyRow
                        columns={columns}
                        title={teachers.length === 0 ? 'No teachers yet' : 'No teachers match'}
                        description={
                          teachers.length === 0
                            ? 'Add teachers from the Teachers screen; their attendance appears here once it is marked.'
                            : 'Try a different name or email.'
                        }
                        action={
                          teachers.length > 0 ? (
                            <Button variant="ghost" type="button" onClick={clearFilters}>
                              Clear filters
                            </Button>
                          ) : undefined
                        }
                      />
                    ) : (
                      filteredTeachers.map((teacher) => (
                        <TeacherRow
                          key={teacher.id}
                          teacher={teacher}
                          onOpen={() => void openReport({ id: teacher.id, name: teacher.name })}
                        />
                      ))
                    )
                  ) : filteredStudents.length === 0 ? (
                    <TableEmptyRow
                      columns={columns}
                      title={students.length === 0 ? 'No students yet' : 'No students match'}
                      description={
                        students.length === 0
                          ? principalMode
                            ? 'Add students to this workspace and their attendance and marks appear here.'
                            : 'Students appear here once they are enrolled in one of your classes.'
                          : 'Try a different name, or clear the class filter.'
                      }
                      action={
                        students.length > 0 && filtersActive ? (
                          <Button variant="ghost" type="button" onClick={clearFilters}>
                            Clear filters
                          </Button>
                        ) : undefined
                      }
                    />
                  ) : (
                    filteredStudents.map((student) => (
                      <StudentRow
                        key={student.id}
                        student={student}
                        onOpen={() => void openReport({ id: student.id, name: student.name })}
                      />
                    ))
                  )}
                </TableBody>
              </Table>
            </TableFrame>
          </div>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Rows                                                                        */
/* -------------------------------------------------------------------------- */

function AttendanceCell({ value, label }: { value: number | null; label: string }) {
  if (value === null) return <span className="text-muted-foreground">Not marked</span>;
  return (
    <div className="flex items-center gap-3">
      <Meter
        value={value}
        max={100}
        toneByValue={{ danger: 60, warning: 75 }}
        className="hidden w-20 sm:block"
        label={`${label}: ${formatPercent(value)} attended`}
      />
      <span className="text-sm tabular">{formatPercent(value)}</span>
    </div>
  );
}

function OpenCell({ name, onOpen }: { name: string; onOpen: () => void }) {
  return (
    <TableCell className="pr-4 text-right print:hidden">
      <Button variant="ghost" size="icon-sm" type="button" aria-label={`Open the report for ${name}`} onClick={onOpen}>
        <ChevronRight />
      </Button>
    </TableCell>
  );
}

function StudentRow({ student, onOpen }: { student: StudentDirectoryRow; onOpen: () => void }) {
  return (
    <TableRow>
      <TableCell className="pl-4">
        <button
          type="button"
          onClick={onOpen}
          className="block w-full text-left outline-none hover:underline focus-visible:underline"
        >
          <PersonCell name={student.name} secondary={student.email} secondaryClassName="md:hidden" />
        </button>
      </TableCell>
      <TableCell className="hidden md:table-cell">
        {student.class ? student.class.name : <span className="text-muted-foreground">Unassigned</span>}
      </TableCell>
      <TableCell>
        <AttendanceCell value={student.attendanceRate} label={student.name} />
      </TableCell>
      <TableCell className="text-right tabular">
        {student.avgScore === null ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          formatPercent(student.avgScore)
        )}
      </TableCell>
      <TableCell>
        <StatusBadge status={student.isActive ? 'active' : 'inactive'} />
      </TableCell>
      <OpenCell name={student.name} onOpen={onOpen} />
    </TableRow>
  );
}

function TeacherRow({ teacher, onOpen }: { teacher: TeacherDirectoryRow; onOpen: () => void }) {
  return (
    <TableRow>
      <TableCell className="pl-4">
        <button
          type="button"
          onClick={onOpen}
          className="block w-full text-left outline-none hover:underline focus-visible:underline"
        >
          <PersonCell name={teacher.name} secondary={teacher.email} secondaryClassName="md:hidden" />
        </button>
      </TableCell>
      <TableCell className="hidden md:table-cell">
        <NameList items={teacher.classes} />
      </TableCell>
      <TableCell>
        <AttendanceCell value={teacher.attendanceRate} label={teacher.name} />
      </TableCell>
      <TableCell>
        <StatusBadge status={teacher.isActive ? 'active' : 'inactive'} />
      </TableCell>
      <OpenCell name={teacher.name} onOpen={onOpen} />
    </TableRow>
  );
}

/** Loading rows for the report card, which has no table header of its own. */
function TableLoadingRowsPanel({ columns }: { columns: number }) {
  return (
    <Table>
      <TableBody>
        <TableLoadingRows columns={columns} />
      </TableBody>
    </Table>
  );
}
