'use client';

import * as React from 'react';
import Link from 'next/link';
import { Building2, CheckCheck, CopyPlus, RotateCw } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { TableEmptyRow, TableFrame } from '@/components/app/data-table';
import { PageHeader } from '@/components/app/page-header';
import { StatStrip } from '@/components/app/stat-strip';
import { EmptyState, ErrorState, StatSkeleton, TableSkeleton } from '@/components/app/states';
import { Toolbar } from '@/components/app/toolbar';
import {
  DayField,
  addDays,
  dayLabel,
  startOfDay,
  toISODate,
} from '@/components/school/attendance/day-field';
import { MonthField, currentMonth, monthLabel, type MonthCursor } from '@/components/school/attendance/month-field';
import { ReportTable, type ReportRow } from '@/components/school/attendance/report-table';
import { MARKS, RosterTable, type Mark, type RosterStudent } from '@/components/school/attendance/roster-table';
import { useSchool } from '@/components/shell/school-shell';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api } from '@/lib/api';
import { getUserFriendlyErrorMessage } from '@/lib/error-handler';
import { formatNumber, formatPercent, pluralize } from '@/lib/format';
import { useMounted } from '@/lib/use-mounted';

type ClassLite = { id: string; name: string; studentCount: number };
type ClassResponse = { id: string; name: string; students?: unknown[] };
type RosterResponse = { class: { id: string; name: string }; date: string; students: RosterStudent[] };
type SaveResponse = { markedCount: number; rejected: { studentId: string; reason: string }[] };
type ReportResponse = { classId: string; year: number; month: number; report: ReportRow[] };

const MARK_LABEL: Record<Mark, string> = { present: 'Present', absent: 'Absent', late: 'Late' };

export default function AttendancePage() {
  const { isPrincipal } = useSchool();
  // Which day is "today" and which month is the current one are read off the
  // viewer's clock, so nothing here may be rendered until after hydration.
  const mounted = useMounted();
  const [view, setView] = React.useState<'mark' | 'report'>('mark');

  const [classes, setClasses] = React.useState<ClassLite[]>([]);
  const [classesLoading, setClassesLoading] = React.useState(true);
  const [classesError, setClassesError] = React.useState<unknown>(null);
  const [classId, setClassId] = React.useState('');
  const [date, setDate] = React.useState<Date>(() => startOfDay(new Date()));

  const [students, setStudents] = React.useState<RosterStudent[]>([]);
  const [baseline, setBaseline] = React.useState<Record<string, string>>({});
  const [draft, setDraft] = React.useState<Record<string, string>>({});
  const [rosterLoading, setRosterLoading] = React.useState(false);
  const [rosterError, setRosterError] = React.useState<unknown>(null);
  const [saving, setSaving] = React.useState(false);

  const [copyOpen, setCopyOpen] = React.useState(false);
  const [pending, setPending] = React.useState<{ classId?: string; date?: Date } | null>(null);

  const [cursor, setCursor] = React.useState<MonthCursor>(() => currentMonth());
  const [report, setReport] = React.useState<ReportRow[]>([]);
  const [reportLoading, setReportLoading] = React.useState(false);
  const [reportError, setReportError] = React.useState<unknown>(null);

  const dateKey = toISODate(date);
  const selectedClass = classes.find((c) => c.id === classId) ?? null;

  // What the roster and the report on screen describe. A response only lands if
  // it is still the one being waited for, and the screen only presents data
  // whose key matches the current class, day and month — so a slow answer for
  // the class you just left can neither overwrite the new one nor be read as if
  // it belonged to it.
  const rosterKey = classId ? `${classId}|${dateKey}` : '';
  const reportKey = classId ? `${classId}|${cursor.year}-${cursor.month}` : '';
  const rosterRequest = React.useRef(0);
  const reportRequest = React.useRef(0);
  const [rosterShown, setRosterShown] = React.useState('');
  const [reportShown, setReportShown] = React.useState('');

  /* ----------------------------------------------------------------- load */

  const loadClasses = React.useCallback(async () => {
    setClassesLoading(true);
    setClassesError(null);
    try {
      const data = await api.get<ClassResponse[]>('/api/classes');
      const list = (Array.isArray(data) ? data : [])
        .map((c) => ({ id: c.id, name: c.name, studentCount: Array.isArray(c.students) ? c.students.length : 0 }))
        .sort((a, b) => a.name.localeCompare(b.name));
      setClasses(list);
      setClassId((prev) => (prev && list.some((c) => c.id === prev) ? prev : (list[0]?.id ?? '')));
    } catch (err) {
      setClassesError(err);
    } finally {
      setClassesLoading(false);
    }
  }, []);

  const loadRoster = React.useCallback(async () => {
    const key = classId ? `${classId}|${dateKey}` : '';
    if (!classId) {
      rosterRequest.current += 1;
      setStudents([]);
      setBaseline({});
      setDraft({});
      setRosterShown(key);
      return;
    }
    const id = ++rosterRequest.current;
    setRosterLoading(true);
    setRosterError(null);
    try {
      const data = await api.get<RosterResponse>(
        `/api/attendance?classId=${encodeURIComponent(classId)}&date=${encodeURIComponent(dateKey)}`
      );
      if (id !== rosterRequest.current) return;
      const roster = Array.isArray(data?.students) ? data.students : [];
      const saved: Record<string, string> = {};
      for (const student of roster) {
        if (student.attendance?.status) saved[student.id] = student.attendance.status;
      }
      setStudents(roster);
      setBaseline(saved);
      setDraft(saved);
    } catch (err) {
      if (id !== rosterRequest.current) return;
      setRosterError(err);
      setStudents([]);
      setBaseline({});
      setDraft({});
    } finally {
      if (id === rosterRequest.current) {
        setRosterLoading(false);
        setRosterShown(key);
      }
    }
  }, [classId, dateKey]);

  const loadReport = React.useCallback(async () => {
    const key = classId ? `${classId}|${cursor.year}-${cursor.month}` : '';
    if (!classId) {
      reportRequest.current += 1;
      setReport([]);
      setReportShown(key);
      return;
    }
    const id = ++reportRequest.current;
    setReportLoading(true);
    setReportError(null);
    try {
      const data = await api.get<ReportResponse>(
        `/api/attendance/report?classId=${encodeURIComponent(classId)}&year=${cursor.year}&month=${cursor.month}`
      );
      if (id !== reportRequest.current) return;
      setReport(Array.isArray(data?.report) ? data.report : []);
    } catch (err) {
      if (id !== reportRequest.current) return;
      setReportError(err);
      setReport([]);
    } finally {
      if (id === reportRequest.current) {
        setReportLoading(false);
        setReportShown(key);
      }
    }
  }, [classId, cursor]);

  React.useEffect(() => {
    void loadClasses();
  }, [loadClasses]);

  React.useEffect(() => {
    void loadRoster();
  }, [loadRoster]);

  React.useEffect(() => {
    if (view === 'report') void loadReport();
  }, [view, loadReport]);

  /* ---------------------------------------------------------------- derive */

  const changed = React.useMemo(
    () => students.filter((s) => draft[s.id] && draft[s.id] !== (baseline[s.id] ?? '')),
    [students, draft, baseline]
  );
  const dirty = changed.length > 0;

  const counts = React.useMemo(() => {
    let present = 0;
    let absent = 0;
    let late = 0;
    let unmarked = 0;
    let other = 0;
    for (const student of students) {
      const status = draft[student.id];
      if (status === 'present') present += 1;
      else if (status === 'absent') absent += 1;
      else if (status === 'late') late += 1;
      else if (!status) unmarked += 1;
      else other += 1;
    }
    const rate = students.length > 0 ? ((present + late) / students.length) * 100 : 0;
    return { present, absent, late, unmarked, other, rate };
  }, [students, draft]);

  const reportTotals = React.useMemo(() => {
    let present = 0;
    let marked = 0;
    let below = 0;
    for (const row of report) {
      present += row.present;
      marked += row.marked;
      if (row.marked > 0 && row.percentage < 75) below += 1;
    }
    return {
      rate: marked > 0 ? (present / marked) * 100 : 0,
      days: report[0]?.totalDays ?? 0,
      below,
      marked,
    };
  }, [report]);

  /* ---------------------------------------------------------------- actions */

  function mark(studentId: string, value: Mark) {
    setDraft((prev) => ({ ...prev, [studentId]: value }));
  }

  function markAll(value: Mark) {
    setDraft((prev) => {
      const next = { ...prev };
      for (const student of students) {
        if (student.attendance?.isLocked && !isPrincipal) continue;
        next[student.id] = value;
      }
      return next;
    });
  }

  function requestChange(next: { classId?: string; date?: Date }) {
    if (dirty) {
      setPending(next);
      return;
    }
    applyChange(next);
  }

  function applyChange(next: { classId?: string; date?: Date }) {
    if (next.classId !== undefined) setClassId(next.classId);
    if (next.date !== undefined) setDate(next.date);
  }

  const save = React.useCallback(async () => {
    if (!classId || changed.length === 0 || saving) return;
    setSaving(true);
    try {
      const result = await api.post<SaveResponse>('/api/attendance', {
        classId,
        date: dateKey,
        entries: changed.map((student) => ({ studentId: student.id, status: draft[student.id] })),
      });
      const rejected = Array.isArray(result?.rejected) ? result.rejected.length : 0;
      toast.success('Attendance saved', {
        description: `${pluralize(changed.length - rejected, 'student')} updated for ${dayLabel(date).toLowerCase()}.${
          rejected > 0 ? ` ${pluralize(rejected, 'record')} stayed locked.` : ''
        }`,
      });
      await loadRoster();
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: 'update' }));
    } finally {
      setSaving(false);
    }
  }, [classId, changed, saving, dateKey, draft, date, loadRoster]);

  React.useEffect(() => {
    if (!dirty) return;
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void save();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dirty, save]);

  async function copyPreviousDay() {
    const from = addDays(date, -1);
    try {
      const result = await api.post<{ copiedCount: number }>('/api/attendance/copy', {
        classId,
        fromDate: toISODate(from),
        toDate: dateKey,
      });
      if (!result?.copiedCount) {
        toast(`Nothing to copy: no attendance was saved on ${dayLabel(from).toLowerCase()}.`);
        return;
      }
      toast.success(`${pluralize(result.copiedCount, 'mark')} copied from ${dayLabel(from).toLowerCase()}`);
      await loadRoster();
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: 'update' }));
      throw err;
    }
  }

  /* ----------------------------------------------------------------- render */

  const noClasses = !classesLoading && !classesError && classes.length === 0;
  // While the class list is still arriving there is nothing to load a roster for
  // yet, so both views stay in their loading state rather than claiming to be empty.
  // `*Shown` lags the selection by exactly one request, so the gap between
  // choosing another class and its answer arriving reads as loading too.
  const rosterBusy = classesLoading || rosterLoading || rosterShown !== rosterKey;
  const reportBusy = classesLoading || reportLoading || reportShown !== reportKey;
  const busy = view === 'mark' ? rosterBusy : reportBusy;
  // A plain refresh keeps the figures on screen; a different class, day or month
  // replaces them with a skeleton, because the old ones describe something else.
  const rosterSkeleton =
    rosterBusy && (classesLoading || rosterShown !== rosterKey || students.length === 0);
  const reportSkeleton =
    reportBusy && (classesLoading || reportShown !== reportKey || report.length === 0);

  // Everything below is keyed to the viewer's own day and month, which the
  // server cannot know: it has its own clock in its own timezone, and would
  // render yesterday's roster for anyone on the other side of the date line.
  // One frame of skeleton is the price of asking the right question.
  if (!mounted) {
    return (
      <>
        <PageHeader title="Attendance" description="Mark a class for one day, then save once." />
        <div className="space-y-6">
          <StatSkeleton count={4} />
          <TableFrame>
            <TableSkeleton rows={8} columns={3} />
          </TableFrame>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Attendance"
        description={
          view === 'mark'
            ? 'Mark a class for one day, then save once.'
            : 'Attendance per student for the month, with the class average.'
        }
        actions={
          view === 'mark' && classId ? (
            <>
              <Button variant="outline" onClick={() => setCopyOpen(true)} disabled={rosterBusy || students.length === 0}>
                <CopyPlus />
                Copy previous day
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" disabled={rosterBusy || students.length === 0}>
                    <CheckCheck />
                    Mark all
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {MARKS.map((value) => (
                    <DropdownMenuItem key={value} onSelect={() => markAll(value)}>
                      {MARK_LABEL[value]}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : null
        }
      >
        <Tabs value={view} onValueChange={(value) => setView(value as 'mark' | 'report')}>
          <TabsList>
            <TabsTrigger value="mark">Mark</TabsTrigger>
            <TabsTrigger value="report">Report</TabsTrigger>
          </TabsList>
        </Tabs>
      </PageHeader>

      {classesError ? (
        <TableFrame>
          <ErrorState error={classesError} onRetry={() => void loadClasses()} />
        </TableFrame>
      ) : noClasses ? (
        <EmptyState
          bordered
          icon={Building2}
          title={isPrincipal ? 'No classes yet' : 'No classes assigned to you'}
          description={
            isPrincipal
              ? 'Attendance is marked one class at a time. Create a class and add students to it first.'
              : 'You will see a roster here once the principal assigns you to a class.'
          }
          action={
            isPrincipal ? (
              <Button asChild variant="outline">
                <Link href="/classes">Go to classes</Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <Toolbar>
            <Select value={classId} onValueChange={(value) => requestChange({ classId: value })} disabled={classesLoading}>
              <SelectTrigger className="w-full sm:w-56" aria-label="Class">
                <SelectValue placeholder="Select a class" />
              </SelectTrigger>
              <SelectContent>
                {classes.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {view === 'mark' ? (
              <DayField value={date} onChange={(next) => requestChange({ date: next })} disabled={classesLoading} />
            ) : (
              <MonthField value={cursor} onChange={setCursor} disabled={classesLoading} />
            )}

            <Button
              variant="ghost"
              size="icon"
              className="ml-auto"
              aria-label="Refresh"
              onClick={() => (view === 'mark' ? void loadRoster() : void loadReport())}
              disabled={busy}
            >
              <RotateCw className={busy ? 'animate-spin' : undefined} />
            </Button>
          </Toolbar>

          {view === 'mark' ? (
            <div className="space-y-6">
              {rosterSkeleton ? (
                <StatSkeleton count={4} />
              ) : (
                <StatStrip
                  stats={[
                    { label: 'Present', value: formatNumber(counts.present), hint: `of ${pluralize(students.length, 'student')}` },
                    { label: 'Absent', value: formatNumber(counts.absent) },
                    { label: 'Late', value: formatNumber(counts.late) },
                    ...(counts.other > 0
                      ? [{ label: 'Leave or half day', value: formatNumber(counts.other) }]
                      : []),
                    {
                      label: 'Not marked',
                      value: formatNumber(counts.unmarked),
                      hint: counts.unmarked === 0 && students.length > 0 ? 'Whole class marked' : undefined,
                    },
                  ]}
                />
              )}

              {rosterError ? (
                <TableFrame>
                  <ErrorState error={rosterError} onRetry={() => void loadRoster()} />
                </TableFrame>
              ) : (
                <div className="space-y-3">
                  <RosterTable
                    students={students}
                    draft={draft}
                    baseline={baseline}
                    onMark={mark}
                    loading={rosterSkeleton}
                    canOverrideLock={isPrincipal}
                    empty={
                      <TableEmptyRow
                        columns={3}
                        title="No students in this class"
                        description={
                          isPrincipal
                            ? 'Add students to this class and they will appear here for marking.'
                            : 'Ask the principal to add students to this class.'
                        }
                        action={
                          isPrincipal ? (
                            <Button asChild variant="outline">
                              <Link href="/classes">Manage class members</Link>
                            </Button>
                          ) : undefined
                        }
                      />
                    }
                  />
                  {students.length > 0 && (
                    <p className="text-xs text-muted-foreground">
                      With a student selected, press P for present, A for absent or L for late to mark and move to the
                      next student.
                    </p>
                  )}
                </div>
              )}

              {dirty && (
                <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 shadow-md">
                  <p className="text-sm">
                    <span className="font-medium">{pluralize(changed.length, 'change')}</span>{' '}
                    <span className="text-muted-foreground">not saved yet.</span>
                  </p>
                  <div className="flex items-center gap-2">
                    <Button variant="ghost" onClick={() => setDraft(baseline)} disabled={saving}>
                      Discard
                    </Button>
                    <Button onClick={() => void save()} disabled={saving}>
                      {saving && <Spinner />}
                      Save attendance
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              {reportSkeleton ? (
                <StatSkeleton count={3} />
              ) : (
                <StatStrip
                  stats={[
                    {
                      label: 'Class attendance',
                      value: reportTotals.marked > 0 ? formatPercent(reportTotals.rate, 0) : '—',
                      hint: monthLabel(cursor),
                    },
                    { label: 'Days recorded', value: formatNumber(reportTotals.days) },
                    {
                      label: 'Below 75%',
                      value: formatNumber(reportTotals.below),
                      hint: reportTotals.below > 0 ? 'Students needing follow-up' : 'No one below the threshold',
                      trend: reportTotals.below > 0 ? 'down' : undefined,
                    },
                  ]}
                />
              )}

              {reportError ? (
                <TableFrame>
                  <ErrorState error={reportError} onRetry={() => void loadReport()} />
                </TableFrame>
              ) : (
                <ReportTable
                  rows={report}
                  loading={reportSkeleton}
                  empty={
                    <TableEmptyRow
                      columns={7}
                      title={`No attendance recorded in ${monthLabel(cursor)}`}
                      description={
                        selectedClass
                          ? `Marks saved for ${selectedClass.name} this month will be summarised here.`
                          : 'Marks saved this month will be summarised here.'
                      }
                      action={
                        <Button variant="outline" onClick={() => setView('mark')}>
                          Mark attendance
                        </Button>
                      }
                    />
                  }
                />
              )}
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={copyOpen}
        onOpenChange={setCopyOpen}
        title={`Copy marks from ${dayLabel(addDays(date, -1)).toLowerCase()}?`}
        description={`Every status saved on ${dayLabel(addDays(date, -1)).toLowerCase()} is written to ${dayLabel(
          date
        ).toLowerCase()} and saved straight away. Marks already saved for this day are replaced.`}
        confirmLabel="Copy marks"
        onConfirm={copyPreviousDay}
      />

      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => !open && setPending(null)}
        title="Discard unsaved marks?"
        description={`${pluralize(changed.length, 'change')} on this roster will be lost. Marks already saved stay as they are.`}
        confirmLabel="Discard"
        destructive
        onConfirm={() => {
          if (pending) applyChange(pending);
          setPending(null);
        }}
      />
    </>
  );
}
