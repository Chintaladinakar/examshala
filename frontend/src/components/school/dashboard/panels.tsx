'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  CalendarCheck,
  CalendarDays,
  Check,
  ClipboardList,
  FileText,
  Users,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { Meter } from '@/components/app/meter';
import { Panel } from '@/components/app/panel';
import { EmptyState } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { Button } from '@/components/ui/button';
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatNumber, formatPercent, formatRelative } from '@/lib/format';
import type {
  ActivityRow,
  AttendanceSummary,
  DashboardClass,
  PendingGradingRow,
  PerformanceOverview,
  TeacherActivityRow,
  WorkspaceOverview,
} from './types';

/* -------------------------------------------------------------------------- */
/* Needs attention                                                             */
/* -------------------------------------------------------------------------- */

export type AttentionItem = {
  key: string;
  label: string;
  /** `null` while the count is still loading or could not be read. */
  count: number | null;
  href: string;
  hint?: string;
};

/**
 * The first thing a principal reads: queues with work waiting in them, each
 * linking to the screen that clears it. Items with nothing waiting are hidden,
 * so an empty queue never takes up space.
 */
export function AttentionPanel({ items }: { items: AttentionItem[] }) {
  const waiting = items.filter((i) => (i.count ?? 0) > 0);
  if (waiting.length === 0) return null;

  return (
    <Panel title="Needs your attention" flush>
      <ul className="divide-y">
        {waiting.map((item) => (
          <li key={item.key}>
            <Link
              href={item.href}
              className="flex items-center justify-between gap-4 px-4 py-3 outline-none transition-colors hover:bg-accent/50 focus-visible:bg-accent/50 md:px-5"
            >
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{item.label}</span>
                {item.hint && <span className="block truncate text-xs text-muted-foreground">{item.hint}</span>}
              </span>
              <span className="flex shrink-0 items-center gap-2">
                <span className="text-sm font-medium tabular">{formatNumber(item.count)}</span>
                <ArrowRight className="size-3.5 text-muted-foreground" aria-hidden="true" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/* -------------------------------------------------------------------------- */
/* Today's classes                                                             */
/* -------------------------------------------------------------------------- */

export function TodayClassesPanel({
  classes,
  timetableHref,
  timetableLabel = 'Timetable',
}: {
  classes: DashboardClass[];
  timetableHref: string;
  timetableLabel?: string;
}) {
  return (
    <Panel
      title="Today’s classes"
      description={classes.length > 0 ? `${classes.length} scheduled` : undefined}
      action={
        <Button asChild variant="ghost" size="sm">
          <Link href={timetableHref}>{timetableLabel}</Link>
        </Button>
      }
      flush
    >
      {classes.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="Nothing scheduled today"
          description="Timetable slots for today appear here as soon as they are set."
          action={
            <Button asChild variant="outline" size="sm">
              <Link href={timetableHref}>Open {timetableLabel.toLowerCase()}</Link>
            </Button>
          }
        />
      ) : (
        <ul className="divide-y">
          {classes.map((c) => (
            <li key={c.id} className="flex items-baseline gap-4 px-4 py-3 md:px-5">
              <span className="w-24 shrink-0 font-mono text-xs text-muted-foreground tabular">
                {c.startTime}–{c.endTime}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{c.subject}</span>
                <span className="block truncate text-xs text-muted-foreground">{c.className}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/* -------------------------------------------------------------------------- */
/* Attendance today                                                            */
/* -------------------------------------------------------------------------- */

export function AttendanceTodayPanel({ summary }: { summary: AttendanceSummary }) {
  const total = summary.present + summary.absent + summary.late;
  // Teacher and principal screens count a late student as attending; only
  // absences count against the rate.
  const attending = summary.present + summary.late;
  const presentPct = total > 0 ? (attending / total) * 100 : 0;

  return (
    <Panel
      title="Attendance today"
      action={
        <Button asChild variant="ghost" size="sm">
          <Link href="/attendance">Attendance</Link>
        </Button>
      }
    >
      {total === 0 ? (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">No attendance has been marked today.</p>
          <Button asChild variant="outline" size="sm">
            <Link href="/attendance">Mark attendance</Link>
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-2xl font-semibold tracking-[-0.03em] tabular">{formatPercent(presentPct, 0)}</span>
            <span className="text-xs text-muted-foreground">
              {formatNumber(attending)} of {formatNumber(total)} present
            </span>
          </div>
          <Meter value={presentPct} toneByValue={{ danger: 60, warning: 75 }} label="Attendance today" />
          <dl className="grid grid-cols-3 gap-3 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">Present</dt>
              <dd className="mt-0.5 tabular">{formatNumber(summary.present)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Absent</dt>
              <dd className="mt-0.5 tabular">{formatNumber(summary.absent)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Late</dt>
              <dd className="mt-0.5 tabular">{formatNumber(summary.late)}</dd>
            </div>
          </dl>
        </div>
      )}
    </Panel>
  );
}

/* -------------------------------------------------------------------------- */
/* Classes still to mark (teacher)                                             */
/* -------------------------------------------------------------------------- */

export type MarkingRow = {
  classId: string;
  className: string;
  total: number;
  present: number;
  absent: number;
  late: number;
};

/**
 * Today's register for each class the teacher takes. The counts come from the
 * same `/api/attendance` call the attendance screen uses, so the dashboard and
 * the marking screen always agree.
 */
export function AttendanceTodayByClassPanel({ rows, loading }: { rows: MarkingRow[]; loading: boolean }) {
  const allMarked = rows.length > 0 && rows.every((r) => r.present + r.absent + r.late >= r.total);

  return (
    <Panel
      title="Attendance today"
      description="Your classes"
      action={
        <Button asChild variant="ghost" size="sm">
          <Link href="/attendance">Mark</Link>
        </Button>
      }
      flush
    >
      {loading ? (
        <ul className="divide-y">
          {[0, 1].map((i) => (
            <li key={i} className="space-y-2 px-4 py-3.5 md:px-5">
              <span className="block h-3.5 w-32 animate-pulse rounded bg-muted" />
              <span className="block h-1 w-full animate-pulse rounded bg-muted" />
            </li>
          ))}
        </ul>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={CalendarCheck}
          title="No classes assigned"
          description="Once you are assigned a class, its daily register shows up here."
        />
      ) : (
        <>
          {allMarked && (
            <p className="flex items-center gap-2 border-b px-4 py-2.5 text-xs text-success md:px-5">
              <Check className="size-3.5" aria-hidden="true" />
              Every class is marked for today.
            </p>
          )}
          <ul className="divide-y">
            {rows.map((r) => {
              const marked = r.present + r.absent + r.late;
              const unmarked = Math.max(0, r.total - marked);
              return (
                <li key={r.classId}>
                  <Link
                    href="/attendance"
                    className="block px-4 py-3 outline-none transition-colors hover:bg-accent/50 focus-visible:bg-accent/50 md:px-5"
                  >
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate text-sm font-medium">{r.className}</span>
                      <span className="shrink-0 text-xs text-muted-foreground tabular">
                        {formatNumber(marked)} of {formatNumber(r.total)} marked
                      </span>
                    </span>
                    <Meter value={marked} max={r.total || 1} className="mt-2" label={`${r.className} marked`} />
                    <span className="mt-1.5 block text-xs text-muted-foreground tabular">
                      {marked === 0
                        ? `${formatNumber(r.total)} students to mark`
                        : [
                            `${formatNumber(r.present)} present`,
                            `${formatNumber(r.absent)} absent`,
                            r.late > 0 ? `${formatNumber(r.late)} late` : null,
                            unmarked > 0 ? `${formatNumber(unmarked)} to mark` : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Panel>
  );
}

/* -------------------------------------------------------------------------- */
/* Pending grading (teacher)                                                   */
/* -------------------------------------------------------------------------- */

export function PendingGradingPanel({ rows }: { rows: PendingGradingRow[] }) {
  return (
    <Panel
      title="Pending grading"
      description="Assignments with submissions you have not reviewed"
      action={
        <Button asChild variant="ghost" size="sm">
          <Link href="/assignments">All assignments</Link>
        </Button>
      }
      flush
    >
      {rows.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="Nothing waiting to be graded"
          description="Submissions appear here as students hand work in."
          action={
            <Button asChild variant="outline" size="sm">
              <Link href="/assignments">Open assignments</Link>
            </Button>
          }
        />
      ) : (
        <ul className="divide-y">
          {rows.slice(0, 6).map((row) => (
            <li key={row.id}>
              <Link
                href="/assignments"
                className="flex items-center justify-between gap-4 px-4 py-3 outline-none transition-colors hover:bg-accent/50 focus-visible:bg-accent/50 md:px-5"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{row.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {row.class || 'No class'} · {row.type}
                  </span>
                </span>
                <span className="shrink-0 text-xs text-muted-foreground tabular">
                  {formatNumber(row.pendingCount)} submitted
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/* -------------------------------------------------------------------------- */
/* Upcoming exams (teacher)                                                    */
/* -------------------------------------------------------------------------- */

export type UpcomingExam = {
  id: string;
  title: string;
  status: string;
  className: string | null;
  scheduledStart: string | null;
  questionCount: number;
};

export function UpcomingExamsPanel({ exams, loading }: { exams: UpcomingExam[]; loading: boolean }) {
  return (
    <Panel
      title="Upcoming exams"
      description="Scheduled for your classes"
      action={
        <Button asChild variant="ghost" size="sm">
          <Link href="/exams">All exams</Link>
        </Button>
      }
      flush
    >
      {loading ? (
        <ul className="divide-y">
          {[0, 1, 2].map((i) => (
            <li key={i} className="flex items-center justify-between gap-4 px-4 py-3.5 md:px-5">
              <span className="h-3.5 w-40 animate-pulse rounded bg-muted" />
              <span className="h-3.5 w-20 animate-pulse rounded bg-muted" />
            </li>
          ))}
        </ul>
      ) : exams.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No exams scheduled"
          description="Create an exam and give it a start time to see it here."
          action={
            <Button asChild variant="outline" size="sm">
              <Link href="/exams">Create an exam</Link>
            </Button>
          }
        />
      ) : (
        <ul className="divide-y">
          {exams.map((exam) => (
            <li key={exam.id}>
              <Link
                href="/exams"
                className="flex items-center justify-between gap-4 px-4 py-3 outline-none transition-colors hover:bg-accent/50 focus-visible:bg-accent/50 md:px-5"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{exam.title}</span>
                  <span className="block truncate text-xs text-muted-foreground" suppressHydrationWarning>
                    {[exam.className, exam.scheduledStart ? formatRelative(exam.scheduledStart) : 'Not scheduled']
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
                <StatusBadge status={exam.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/* -------------------------------------------------------------------------- */
/* Recent activity                                                             */
/* -------------------------------------------------------------------------- */

/** The backend falls back to the raw action type for actions it has no label for. */
function sentenceCase(text: string): string {
  const s = text.trim();
  if (!s) return s;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function RecentActivityPanel({ feed, logHref }: { feed: ActivityRow[]; logHref?: string }) {
  return (
    <Panel
      title="Recent activity"
      action={
        logHref && (
          <Button asChild variant="ghost" size="sm">
            <Link href={logHref}>Activity log</Link>
          </Button>
        )
      }
      flush
    >
      {feed.length === 0 ? (
        <EmptyState
          icon={Activity}
          title="No activity yet"
          description="Attendance, assignments and new accounts are recorded here as they happen."
        />
      ) : (
        <ul className="divide-y">
          {feed.map((row) => (
            <li key={row.id} className="px-4 py-3 md:px-5">
              <p className="text-sm">{sentenceCase(row.description)}</p>
              <p className="mt-0.5 text-xs text-muted-foreground" suppressHydrationWarning>
                {row.actor} · {formatRelative(row.timestamp)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/* -------------------------------------------------------------------------- */
/* Performance overview                                                        */
/* -------------------------------------------------------------------------- */

const performanceChartConfig = {
  score: { label: 'Average', color: 'var(--chart-1)' },
} satisfies ChartConfig;

export function PerformanceOverviewPanel({
  overview,
  resultsHref,
}: {
  overview: PerformanceOverview;
  resultsHref: string;
}) {
  const subjects = overview.subjectPerformanceTrend ?? [];
  const classes = (overview.classAverageScores ?? []).filter((c) => c.average !== null);
  const hasData = subjects.length > 0 || classes.length > 0;

  return (
    <Panel
      title="Performance overview"
      description="Averages across every published result"
      action={
        <Button asChild variant="ghost" size="sm">
          <Link href={resultsHref}>Results</Link>
        </Button>
      }
    >
      {!hasData ? (
        <EmptyState
          icon={FileText}
          title="No results published yet"
          description="Subject and class averages appear once exam results are published."
          action={
            <Button asChild variant="outline" size="sm">
              <Link href={resultsHref}>Open results</Link>
            </Button>
          }
        />
      ) : (
        <div className="space-y-6">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-xs text-muted-foreground">Average score</dt>
              <dd className="mt-0.5 font-medium tabular">{formatPercent(overview.averageScore, 0)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Pass rate</dt>
              <dd className="mt-0.5 font-medium tabular">{formatPercent(overview.passPercentage, 0)}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs text-muted-foreground">Strongest class</dt>
              <dd className="mt-0.5 truncate font-medium">{overview.topClass ?? '—'}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs text-muted-foreground">Needs support</dt>
              {/* With one scored class the strongest and weakest are the same row; say so. */}
              <dd className="mt-0.5 truncate font-medium">
                {overview.weakestClass && overview.weakestClass !== overview.topClass
                  ? overview.weakestClass
                  : '—'}
              </dd>
            </div>
          </dl>

          {subjects.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-medium">Average by subject</h3>
              <ChartContainer config={performanceChartConfig} className="aspect-auto h-52 w-full">
                <BarChart data={subjects} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="subject" tickLine={false} axisLine={false} tickMargin={8} interval={0} />
                  <YAxis
                    domain={[0, 100]}
                    ticks={[0, 25, 50, 75, 100]}
                    tickLine={false}
                    axisLine={false}
                    tickMargin={6}
                    width={46}
                    tickFormatter={(v: number) => `${v}%`}
                  />
                  <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
                  {/* No grow-in animation: the design system rules out page-load choreography. */}
                  <Bar
                    dataKey="score"
                    fill="var(--color-score)"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={48}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ChartContainer>
            </div>
          )}

          {classes.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-medium">Average by class</h3>
              <ul className="space-y-3">
                {classes.map((c) => (
                  <li key={c.className} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="min-w-0 truncate">{c.className}</span>
                      <span className="shrink-0 text-muted-foreground tabular">{formatPercent(c.average, 0)}</span>
                    </div>
                    <Meter value={c.average ?? 0} label={`${c.className} average`} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}

/* -------------------------------------------------------------------------- */
/* Teacher activity (principal)                                                */
/* -------------------------------------------------------------------------- */

export function TeacherActivityPanel({ teachers }: { teachers: TeacherActivityRow[] }) {
  return (
    <Panel
      title="Teacher activity"
      description="Workload across the teaching staff"
      action={
        <Button asChild variant="ghost" size="sm">
          <Link href="/principal/teachers">Manage teachers</Link>
        </Button>
      }
      flush
      bodyClassName="overflow-x-auto"
    >
      {teachers.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No teachers yet"
          description="Invite teachers so they can take classes, set exams and mark attendance."
          action={
            <Button asChild variant="outline" size="sm">
              <Link href="/principal/teachers">Invite a teacher</Link>
            </Button>
          }
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-4 md:pl-5">Teacher</TableHead>
              <TableHead className="text-right">Classes</TableHead>
              <TableHead className="text-right">Exams</TableHead>
              <TableHead className="hidden pr-4 text-right md:table-cell md:pr-5">Assignments</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {teachers.map((t) => (
              <TableRow key={t.id}>
                <TableCell className="pl-4 font-medium md:pl-5">{t.teacherName}</TableCell>
                <TableCell className="text-right tabular">{formatNumber(t.classesAssigned)}</TableCell>
                <TableCell className="text-right tabular">{formatNumber(t.examsCreated)}</TableCell>
                <TableCell className="hidden pr-4 text-right tabular md:table-cell md:pr-5">
                  {formatNumber(t.assignmentsCreated ?? 0)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Panel>
  );
}

/* -------------------------------------------------------------------------- */
/* Workspace setup checklist                                                   */
/* -------------------------------------------------------------------------- */

export type SetupStep = { key: string; label: string; description: string; href: string; done: boolean };

export function setupSteps(overview: WorkspaceOverview, announcementCount: number): SetupStep[] {
  return [
    {
      key: 'classes',
      label: 'Create your classes',
      description: 'Classes hold students, timetables and exams.',
      href: '/classes',
      done: overview.totalClasses > 0,
    },
    {
      key: 'teachers',
      label: 'Invite teachers',
      description: 'Teachers mark attendance, set exams and grade work.',
      href: '/principal/teachers',
      done: overview.totalTeachers > 0,
    },
    {
      key: 'students',
      label: 'Enrol students',
      description: 'Add students directly or approve their admission requests.',
      href: '/principal/students',
      done: overview.totalStudents > 0,
    },
    {
      key: 'exam',
      label: 'Publish an exam',
      description: 'Build it from the question bank and schedule a sitting.',
      href: '/principal/exams',
      done: overview.activeExams > 0,
    },
    {
      key: 'announcement',
      label: 'Post an announcement',
      description: 'Tell the whole workspace that EDUsphere is live.',
      href: '/principal/announcements',
      done: announcementCount > 0,
    },
  ];
}

/**
 * Shown only while a workspace is still being set up. Every row links to the
 * screen that completes it.
 */
export function SetupChecklistPanel({ steps }: { steps: SetupStep[] }) {
  const done = steps.filter((s) => s.done).length;
  const pct = steps.length > 0 ? (done / steps.length) * 100 : 0;

  return (
    <Panel
      title="Finish setting up this workspace"
      description={`${done} of ${steps.length} done`}
      flush
    >
      <div className="px-4 pb-3 pt-4 md:px-5">
        <Meter value={pct} label="Setup progress" />
      </div>
      <ul className="divide-y border-t">
        {steps.map((step) => (
          <li key={step.key}>
            <Link
              href={step.href}
              className="flex items-center justify-between gap-4 px-4 py-3 outline-none transition-colors hover:bg-accent/50 focus-visible:bg-accent/50 md:px-5"
            >
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{step.label}</span>
                <span className="block truncate text-xs text-muted-foreground">{step.description}</span>
              </span>
              {step.done ? (
                <StatusBadge status="completed" tone="success">
                  Done
                </StatusBadge>
              ) : (
                <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              )}
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
