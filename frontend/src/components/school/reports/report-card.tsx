'use client';

import * as React from 'react';
import { CalendarCheck, ClipboardList, Download, LineChart as LineChartIcon } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts';
import { TableEmptyRow } from '@/components/app/data-table';
import { Meter } from '@/components/app/meter';
import { Panel } from '@/components/app/panel';
import { StatStrip } from '@/components/app/stat-strip';
import { EmptyState } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { Toolbar } from '@/components/app/toolbar';
import { Button } from '@/components/ui/button';
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDate, formatDateTime, formatNumber, formatPercent, formatScore, pluralize } from '@/lib/format';
import {
  PERIODS,
  downloadCsv,
  fileSlug,
  meanPercentage,
  periodCutoff,
  summariseBySubject,
  tallyAttendance,
  todayStamp,
  withinCutoff,
  type AttendanceMark,
  type ExamResultRecord,
  type PeriodValue,
  type ReportCardData,
  type StudentReportCard,
} from './report-model';

const ALL = '__all__';

const trendConfig = {
  percentage: { label: 'Percentage', color: 'var(--chart-1)' },
} satisfies ChartConfig;

const subjectConfig = {
  average: { label: 'Average', color: 'var(--chart-1)' },
} satisfies ChartConfig;

/**
 * One person's report: the student transcript, or a teacher's own attendance
 * and the results of the classes they teach. The period and subject filters
 * narrow every figure on the screen at once, so the headline numbers always
 * describe the rows in the tables below them.
 */
export function ReportCard({ data }: { data: ReportCardData }) {
  const [period, setPeriod] = React.useState<PeriodValue>('all');
  const [subject, setSubject] = React.useState(ALL);

  const cutoff = React.useMemo(() => periodCutoff(period), [period]);

  const attendance = React.useMemo(
    () => data.attendance.filter((mark) => withinCutoff(mark.date, cutoff)),
    [data.attendance, cutoff]
  );

  const allResults = data.isTutor ? data.classResults : data.results;

  const subjects = React.useMemo(() => {
    const names = new Set(allResults.map((result) => result.subject || 'Unnamed subject'));
    return [...names].sort((a, b) => a.localeCompare(b));
  }, [allResults]);

  // A subject can disappear when the period narrows; fall back to all subjects.
  React.useEffect(() => {
    if (subject !== ALL && !subjects.includes(subject)) setSubject(ALL);
  }, [subject, subjects]);

  const results = React.useMemo(
    () =>
      allResults.filter(
        (result) =>
          withinCutoff(result.createdAt, cutoff) && (subject === ALL || result.subject === subject)
      ),
    [allResults, cutoff, subject]
  );

  const tally = React.useMemo(() => tallyAttendance(attendance), [attendance]);
  const average = React.useMemo(() => meanPercentage(results), [results]);

  const filtersActive = period !== 'all' || subject !== ALL;
  const person = data.isTutor ? data.tutor : data.student;

  return (
    <>
      <StatStrip
        stats={
          data.isTutor
            ? [
                { label: 'Own attendance', value: formatPercent(tally.rate), hint: `${pluralize(tally.marks, 'day')} marked` },
                { label: 'Classes taught', value: formatNumber(data.classes.length) },
                { label: 'Results in those classes', value: formatNumber(results.length) },
                { label: 'Their average', value: formatPercent(average) },
              ]
            : [
                { label: 'Attendance', value: formatPercent(tally.rate), hint: `${pluralize(tally.marks, 'day')} marked` },
                { label: 'Days absent', value: formatNumber(tally.absent) },
                { label: 'Results marked', value: formatNumber(results.length) },
                { label: 'Average score', value: formatPercent(average) },
              ]
        }
      />

      {filtersActive && (
        // The filter controls do not print, so the sheet states what it covers.
        <p className="hidden pt-4 text-sm text-muted-foreground print:block">
          {`${PERIODS.find((entry) => entry.value === period)?.label ?? 'All time'}${
            subject === ALL ? ', all subjects' : `, ${subject}`
          }`}
        </p>
      )}

      <Toolbar className="mt-6 print:hidden">
        <Select value={period} onValueChange={(value) => setPeriod(value as PeriodValue)}>
          <SelectTrigger className="w-40" aria-label="Filter by period">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PERIODS.map((entry) => (
              <SelectItem key={entry.value} value={entry.value}>
                {entry.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {subjects.length > 1 && (
          <Select value={subject} onValueChange={setSubject}>
            <SelectTrigger className="w-44" aria-label="Filter results by subject">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All subjects</SelectItem>
              {subjects.map((name) => (
                <SelectItem key={name} value={name}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {filtersActive && (
          <Button
            variant="ghost"
            type="button"
            onClick={() => {
              setPeriod('all');
              setSubject(ALL);
            }}
          >
            Clear filters
          </Button>
        )}
      </Toolbar>

      <div className="space-y-6">
        {data.isTutor ? (
          <SubjectBreakdown person={person.name} results={results} />
        ) : (
          <ScoreTrend person={person.name} results={results} />
        )}

        <ResultsPanel
          person={person.name}
          results={results}
          forTeacher={data.isTutor}
          filtersActive={filtersActive}
        />

        {!data.isTutor && <AttemptsPanel data={data} cutoff={cutoff} />}

        <AttendancePanel person={person.name} records={attendance} filtersActive={filtersActive} />
      </div>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Score trend (student)                                                       */
/* -------------------------------------------------------------------------- */

function ScoreTrend({ person, results }: { person: string; results: ExamResultRecord[] }) {
  const points = React.useMemo(
    () =>
      [...results]
        .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
        .map((result) => ({
          label: formatDate(result.createdAt, { day: 'numeric', month: 'short' }),
          percentage: result.percentage,
          subject: result.subject,
        })),
    [results]
  );

  return (
    <Panel
      title="Score trend"
      description={points.length >= 2 ? 'Every marked result in order, as a percentage.' : undefined}
      flush={points.length < 2}
    >
      {points.length < 2 ? (
        <EmptyState
          icon={LineChartIcon}
          title="Not enough results for a trend"
          description={
            points.length === 1
              ? `${person} has one marked result in this period. A second one draws the trend.`
              : 'A trend appears once two or more exams have been marked in the chosen period.'
          }
        />
      ) : (
        <ChartContainer config={trendConfig} className="aspect-auto h-48 w-full">
          <LineChart data={points} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} />
            <YAxis domain={[0, 100]} width={32} tickLine={false} axisLine={false} unit="%" />
            <ChartTooltip
              cursor={false}
              content={<ChartTooltipContent indicator="line" labelKey="subject" />}
            />
            <Line
              dataKey="percentage"
              type="monotone"
              stroke="var(--color-percentage)"
              strokeWidth={2}
              dot={{ r: 3, fill: 'var(--color-percentage)' }}
              activeDot={{ r: 5 }}
            />
          </LineChart>
        </ChartContainer>
      )}
    </Panel>
  );
}

/* -------------------------------------------------------------------------- */
/* Subject breakdown (teacher)                                                 */
/* -------------------------------------------------------------------------- */

function SubjectBreakdown({ person, results }: { person: string; results: ExamResultRecord[] }) {
  const rows = React.useMemo(() => summariseBySubject(results), [results]);
  const chartData = React.useMemo(
    () => rows.filter((row) => row.average !== null).map((row) => ({ label: row.subject, average: row.average })),
    [rows]
  );

  return (
    <Panel
      title="Results by subject"
      description={rows.length > 0 ? `Across the classes ${person} teaches.` : undefined}
      action={
        rows.length > 0 ? (
          <Button
            variant="ghost"
            size="sm"
            className="print:hidden"
            type="button"
            onClick={() =>
              downloadCsv(`${fileSlug(person)}-by-subject-${todayStamp()}.csv`, [
                ['Subject', 'Results', 'Average %', 'Highest %', 'Lowest %'],
                ...rows.map((row) => [row.subject, row.results, row.average, row.highest, row.lowest]),
              ])
            }
          >
            <Download />
            CSV
          </Button>
        ) : undefined
      }
      flush={rows.length === 0}
      bodyClassName={rows.length > 0 ? 'space-y-5' : undefined}
    >
      {rows.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No marked results yet"
          description="Results of the students in this teacher's classes appear here once an exam is marked."
        />
      ) : (
        <>
          {/* One bar is not a distribution; the list below already says it. */}
          {chartData.length > 1 && (
            <ChartContainer config={subjectConfig} className="aspect-auto h-44 w-full">
              <BarChart data={chartData} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} />
                <YAxis domain={[0, 100]} width={32} tickLine={false} axisLine={false} unit="%" />
                <ChartTooltip cursor={false} content={<ChartTooltipContent indicator="line" />} />
                <Bar dataKey="average" fill="var(--color-average)" radius={[4, 4, 0, 0]} maxBarSize={56} />
              </BarChart>
            </ChartContainer>
          )}
          <ul className="divide-y border-t">
            {rows.map((row) => (
              <li key={row.subject} className="flex items-center gap-4 pt-3 pb-3 last:pb-0">
                <span className="min-w-0 flex-1 truncate text-sm">{row.subject}</span>
                <span className="shrink-0 text-xs text-muted-foreground tabular">
                  {pluralize(row.results, 'result')}
                </span>
                <div className="hidden w-24 shrink-0 sm:block">
                  <Meter value={row.average ?? 0} max={100} label={`${row.subject} average`} />
                </div>
                <span className="w-14 shrink-0 text-right text-sm tabular">{formatPercent(row.average)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}

/* -------------------------------------------------------------------------- */
/* Results table                                                               */
/* -------------------------------------------------------------------------- */

function ResultsPanel({
  person,
  results,
  forTeacher,
  filtersActive,
}: {
  person: string;
  results: ExamResultRecord[];
  forTeacher: boolean;
  filtersActive: boolean;
}) {
  const ordered = React.useMemo(
    () => [...results].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [results]
  );

  return (
    <Panel
      title={forTeacher ? 'Every result in those classes' : 'Results'}
      description={ordered.length > 0 ? pluralize(ordered.length, 'result') : undefined}
      action={
        ordered.length > 0 ? (
          <Button
            variant="ghost"
            size="sm"
            className="print:hidden"
            type="button"
            onClick={() =>
              downloadCsv(`${fileSlug(person)}-results-${todayStamp()}.csv`, [
                ['Date', 'Subject', 'Score', 'Total', 'Percentage', 'Grade', 'Rank', 'Status', 'Feedback'],
                ...ordered.map((row) => [
                  formatDate(row.createdAt),
                  row.subject,
                  row.score,
                  row.totalMarks,
                  row.percentage,
                  row.grade,
                  row.rank,
                  row.status,
                  row.feedback,
                ]),
              ])
            }
          >
            <Download />
            CSV
          </Button>
        ) : undefined
      }
      flush
    >
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="pl-4">Subject</TableHead>
            <TableHead className="hidden text-right sm:table-cell">Score</TableHead>
            <TableHead className="w-40">Percentage</TableHead>
            <TableHead className="hidden md:table-cell">Grade</TableHead>
            {!forTeacher && <TableHead className="hidden text-right lg:table-cell">Rank</TableHead>}
            <TableHead>Status</TableHead>
            <TableHead className="hidden pr-4 lg:table-cell">Marked</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {ordered.length === 0 ? (
            <TableEmptyRow
              columns={forTeacher ? 6 : 7}
              title="No results here"
              description={
                filtersActive
                  ? 'Nothing was marked in the chosen period. Widen the period or clear the subject filter.'
                  : 'A result appears once an exam has been marked and published.'
              }
            />
          ) : (
            ordered.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="max-w-[12rem] pl-4">
                  <p className="truncate font-medium">{row.subject}</p>
                  {row.feedback && (
                    <p className="truncate text-xs text-muted-foreground" title={row.feedback}>
                      {row.feedback}
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground lg:hidden">{formatDate(row.createdAt)}</p>
                </TableCell>
                <TableCell className="hidden text-right tabular sm:table-cell">
                  {formatScore(row.score, row.totalMarks)}
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-3">
                    <Meter
                      value={row.percentage}
                      max={100}
                      className="hidden w-20 sm:block"
                      label={`${row.subject}: ${formatPercent(row.percentage)}`}
                    />
                    <span className="text-sm tabular">{formatPercent(row.percentage)}</span>
                  </div>
                </TableCell>
                <TableCell className="hidden md:table-cell">{row.grade || '—'}</TableCell>
                {!forTeacher && (
                  <TableCell className="hidden text-right tabular lg:table-cell">
                    {row.rank === null ? <span className="text-muted-foreground">—</span> : `#${row.rank}`}
                  </TableCell>
                )}
                <TableCell>
                  <StatusBadge status={row.status} />
                </TableCell>
                <TableCell className="hidden pr-4 text-muted-foreground lg:table-cell">
                  {formatDate(row.createdAt)}
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </Panel>
  );
}

/* -------------------------------------------------------------------------- */
/* Online attempts (student)                                                   */
/* -------------------------------------------------------------------------- */

function AttemptsPanel({ data, cutoff }: { data: StudentReportCard; cutoff: number | null }) {
  const attempts = React.useMemo(
    () =>
      data.attempts
        .filter((attempt) => withinCutoff(attempt.startedAt, cutoff))
        .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()),
    [data.attempts, cutoff]
  );

  if (attempts.length === 0) return null;

  return (
    <Panel title="Online attempts" description={pluralize(attempts.length, 'attempt')} flush>
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="pl-4">Exam</TableHead>
            <TableHead className="hidden sm:table-cell">Started</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Score</TableHead>
            <TableHead className="pr-4 text-right">Tab switches</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {attempts.map((attempt) => (
            <TableRow key={attempt.id}>
              <TableCell className="max-w-[12rem] pl-4">
                <p className="truncate font-medium">{attempt.Assignment?.Test?.title ?? 'Online exam'}</p>
                <p className="truncate text-xs text-muted-foreground sm:hidden">
                  {formatDateTime(attempt.startedAt)}
                </p>
              </TableCell>
              <TableCell className="hidden text-muted-foreground sm:table-cell">
                {formatDateTime(attempt.startedAt)}
              </TableCell>
              <TableCell>
                <StatusBadge status={attempt.status} />
              </TableCell>
              <TableCell className="text-right tabular">
                {attempt.Result ? formatScore(attempt.Result.score, attempt.Result.maxScore) : '—'}
              </TableCell>
              <TableCell className="pr-4 text-right tabular">
                <span className={attempt.focusLoss > 0 ? 'text-warning' : undefined}>
                  {formatNumber(attempt.focusLoss)}
                </span>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Panel>
  );
}

/* -------------------------------------------------------------------------- */
/* Attendance ledger                                                           */
/* -------------------------------------------------------------------------- */

function AttendancePanel({
  person,
  records,
  filtersActive,
}: {
  person: string;
  records: AttendanceMark[];
  filtersActive: boolean;
}) {
  const tally = tallyAttendance(records);
  const ordered = React.useMemo(
    () => [...records].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [records]
  );

  return (
    <Panel
      title="Attendance"
      description={
        tally.marks > 0
          ? `${pluralize(tally.attended, 'day')} attended of ${formatNumber(tally.marks)} marked${
              tally.late > 0 ? `, including ${pluralize(tally.late, 'late arrival')}` : ''
            }${tally.other > 0 ? `. ${pluralize(tally.other, 'day')} on leave or half day` : ''}.`
          : undefined
      }
      action={
        ordered.length > 0 ? (
          <Button
            variant="ghost"
            size="sm"
            className="print:hidden"
            type="button"
            onClick={() =>
              downloadCsv(`${fileSlug(person)}-attendance-${todayStamp()}.csv`, [
                ['Date', 'Class', 'Status', 'Counts as attended'],
                ...ordered.map((row) => [
                  formatDate(row.date),
                  row.Class?.name ?? '',
                  row.status,
                  tallyAttendance([row]).attended === 1 ? 'yes' : 'no',
                ]),
              ])
            }
          >
            <Download />
            CSV
          </Button>
        ) : undefined
      }
      flush
    >
      {ordered.length === 0 ? (
        <EmptyState
          icon={CalendarCheck}
          title="No attendance marks"
          description={
            filtersActive
              ? 'Nothing was marked in the chosen period. Try a wider period.'
              : 'Marks appear here once a teacher takes attendance for one of these classes.'
          }
        />
      ) : (
        <>
          <div className="border-b px-4 py-3 md:px-5">
            <Meter
              value={tally.rate ?? 0}
              max={100}
              toneByValue={{ danger: 60, warning: 75 }}
              label={`${person} attended ${formatPercent(tally.rate)} of marked days`}
            />
          </div>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">Date</TableHead>
                <TableHead>Class</TableHead>
                <TableHead className="pr-4">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ordered.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="pl-4">{formatDate(row.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</TableCell>
                  <TableCell className="text-muted-foreground">{row.Class?.name ?? '—'}</TableCell>
                  <TableCell className="pr-4">
                    <StatusBadge status={row.status} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      )}
    </Panel>
  );
}
