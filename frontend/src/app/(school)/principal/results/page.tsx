'use client';

import * as React from 'react';
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { RotateCw, Trophy } from 'lucide-react';
import { toast } from 'sonner';
import { examPhase, phaseLabel } from '@/components/school/exams/exam-model';
import {
  resultsPath,
  type ExamResultRow,
  type InstitutionResults,
} from '@/components/school/oversight/oversight-model';
import { AsOf } from '@/components/school/oversight/oversight-shared';
import { PrincipalOnly } from '@/components/school/people/people-shared';
import { TableEmptyRow, TableFrame, TableLoadingRows } from '@/components/app/data-table';
import { Meter } from '@/components/app/meter';
import { PageHeader } from '@/components/app/page-header';
import { Panel } from '@/components/app/panel';
import { StatStrip } from '@/components/app/stat-strip';
import { EmptyState, ErrorState, StatSkeleton } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { Toolbar } from '@/components/app/toolbar';
import { useSchool } from '@/components/shell/school-shell';
import { Button } from '@/components/ui/button';
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api } from '@/lib/api';
import { serverErrorMessage } from '@/lib/error-handler';
import { formatNumber, formatPercent, formatScore, pluralize } from '@/lib/format';

const ALL = '__all__';

const chartConfig = {
  count: { label: 'Attempts', color: 'var(--chart-1)' },
} satisfies ChartConfig;

/**
 * Institution-wide results. Every figure counts marked attempts, so an exam
 * nobody has sat shows no average rather than a zero.
 */
export default function PrincipalResultsPage() {
  const { principalMode } = useSchool();

  const [data, setData] = React.useState<InstitutionResults | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState<unknown>(null);

  const [classId, setClassId] = React.useState(ALL);
  const [subject, setSubject] = React.useState(ALL);
  const [examId, setExamId] = React.useState(ALL);
  const [tab, setTab] = React.useState('exams');

  const hasData = data !== null;

  const load = React.useCallback(
    async (keepData: boolean) => {
      if (keepData) setRefreshing(true);
      else setLoading(true);
      try {
        const next = await api.get<InstitutionResults>(
          resultsPath({
            classId: classId === ALL ? undefined : classId,
            subject: subject === ALL ? undefined : subject,
            examId: examId === ALL ? undefined : examId,
          })
        );
        setData(next);
        setError(null);
      } catch (err) {
        if (keepData) toast.error(serverErrorMessage(err, 'load'));
        else setError(err);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [classId, subject, examId]
  );

  React.useEffect(() => {
    if (!principalMode) {
      setLoading(false);
      return;
    }
    void load(hasData);
    // `hasData` is read once per filter change on purpose: the first load shows
    // skeletons, later ones keep the numbers on screen while they update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [principalMode, load]);

  const filters = data?.filters;
  const summary = data?.summary;

  const examOptions = React.useMemo(() => {
    const all = filters?.exams ?? [];
    return all.filter(
      (e) => (classId === ALL || e.classId === classId) && (subject === ALL || (e.subject ?? '') === subject)
    );
  }, [filters?.exams, classId, subject]);

  // Narrowing the class or subject can orphan the chosen exam.
  React.useEffect(() => {
    if (examId !== ALL && !examOptions.some((e) => e.id === examId)) setExamId(ALL);
  }, [examId, examOptions]);

  const filtersActive = classId !== ALL || subject !== ALL || examId !== ALL;

  function clearFilters() {
    setClassId(ALL);
    setSubject(ALL);
    setExamId(ALL);
  }

  if (!principalMode) {
    return <PrincipalOnly title="Results" what="Reading institution-wide results" />;
  }

  if (error && !hasData) {
    return (
      <>
        <PageHeader title="Results" description="Marked attempts across every exam in the institution." />
        <Panel flush>
          <ErrorState error={error} title="Results didn’t load" onRetry={() => void load(false)} />
        </Panel>
      </>
    );
  }

  const attempts = summary?.attempts ?? 0;

  return (
    <>
      <PageHeader
        title="Results"
        description="Marked attempts across every exam in the institution."
        actions={
          <>
            <AsOf at={data?.asOf} className="mr-1 hidden sm:inline" />
            <Button variant="outline" onClick={() => void load(true)} disabled={loading || refreshing}>
              <RotateCw className={refreshing ? 'animate-spin' : undefined} />
              Refresh
            </Button>
          </>
        }
      />

      {loading ? (
        <StatSkeleton />
      ) : (
        <StatStrip
          stats={[
            { label: 'Marked attempts', value: formatNumber(attempts) },
            { label: 'Average', value: formatPercent(summary?.averagePercentage ?? null) },
            {
              label: 'Pass rate',
              value: summary?.passRate === null || summary?.passRate === undefined ? '—' : formatPercent(summary.passRate),
              hint:
                summary && summary.passMeasuredOn > 0
                  ? `Of ${pluralize(summary.passMeasuredOn, 'attempt')} with a pass mark`
                  : 'No exam sets a pass mark',
            },
            { label: 'Students', value: formatNumber(summary?.students ?? 0) },
          ]}
        />
      )}

      <Toolbar className="mt-6">
        <Select value={classId} onValueChange={setClassId}>
          <SelectTrigger className="w-44" aria-label="Filter by class">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All classes</SelectItem>
            {(filters?.classes ?? []).map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={subject} onValueChange={setSubject}>
          <SelectTrigger className="w-40" aria-label="Filter by subject">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All subjects</SelectItem>
            {(filters?.subjects ?? []).map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={examId} onValueChange={setExamId}>
          <SelectTrigger className="w-full sm:w-64" aria-label="Filter by exam">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All exams</SelectItem>
            {examOptions.map((e) => (
              <SelectItem key={e.id} value={e.id}>
                {e.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {filtersActive && (
          <Button variant="ghost" onClick={clearFilters}>
            Clear filters
          </Button>
        )}
      </Toolbar>

      <div className="space-y-6">
        <Panel
          title="Score distribution"
          description={
            loading
              ? undefined
              : attempts > 0
                ? `${pluralize(attempts, 'marked attempt')} by band of the exam total.`
                : undefined
          }
          flush={attempts === 0 && !loading}
        >
          {loading ? (
            <Skeleton className="h-48 w-full" />
          ) : attempts === 0 ? (
            <EmptyState
              icon={Trophy}
              title="No marked attempts yet"
              description={
                filtersActive
                  ? 'Nothing matches these filters. Clear them, or choose an exam students have already sat.'
                  : 'Scores appear here once students sit a published exam and it is marked.'
              }
              action={
                filtersActive ? (
                  <Button variant="outline" onClick={clearFilters}>
                    Clear filters
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <ChartContainer config={chartConfig} className="aspect-auto h-48 w-full">
              <BarChart data={data?.distribution ?? []} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} />
                <YAxis allowDecimals={false} width={24} tickLine={false} axisLine={false} />
                <ChartTooltip cursor={false} content={<ChartTooltipContent indicator="line" />} />
                <Bar dataKey="count" fill="var(--color-count)" radius={[4, 4, 0, 0]} maxBarSize={64} />
              </BarChart>
            </ChartContainer>
          )}
        </Panel>

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="exams">By exam</TabsTrigger>
            <TabsTrigger value="classes">By class</TabsTrigger>
            <TabsTrigger value="students">Top students</TabsTrigger>
          </TabsList>

          <TabsContent value="exams" className="pt-2">
            <TableFrame>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="pl-4">Exam</TableHead>
                    <TableHead className="hidden md:table-cell">Class</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Attempts</TableHead>
                    <TableHead className="w-48 pr-4">Average</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableLoadingRows columns={5} />
                  ) : (data?.byExam.length ?? 0) === 0 ? (
                    <TableEmptyRow
                      columns={5}
                      title="No exams here"
                      description={
                        filtersActive
                          ? 'Nothing matches these filters.'
                          : 'Results appear once a teacher publishes an exam and students sit it.'
                      }
                      action={
                        filtersActive ? (
                          <Button variant="ghost" onClick={clearFilters}>
                            Clear filters
                          </Button>
                        ) : undefined
                      }
                    />
                  ) : (
                    (data?.byExam ?? []).map((row) => (
                      <ExamRow key={row.id} row={row} onSelect={() => setExamId(row.id)} />
                    ))
                  )}
                </TableBody>
              </Table>
            </TableFrame>
          </TabsContent>

          <TabsContent value="classes" className="space-y-6 pt-2">
            <TableFrame>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="pl-4">Class</TableHead>
                    <TableHead className="hidden text-right sm:table-cell">Exams</TableHead>
                    <TableHead className="text-right">Attempts</TableHead>
                    <TableHead className="w-48 pr-4">Average</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableLoadingRows columns={4} />
                  ) : (data?.byClass.length ?? 0) === 0 ? (
                    <TableEmptyRow
                      columns={4}
                      title="Nothing to compare yet"
                      description="A class appears here once one of its exams has been marked."
                    />
                  ) : (
                    (data?.byClass ?? []).map((row) => (
                      <TableRow key={row.classId}>
                        <TableCell className="pl-4 font-medium">{row.className}</TableCell>
                        <TableCell className="hidden text-right tabular sm:table-cell">
                          {formatNumber(row.exams)}
                        </TableCell>
                        <TableCell className="text-right tabular">{formatNumber(row.attempts)}</TableCell>
                        <TableCell className="pr-4">
                          <AverageCell value={row.averagePercentage} label={row.className} />
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableFrame>

            {!loading && (data?.bySubject.length ?? 0) > 0 && (
              <Panel title="By subject" flush>
                <ul className="divide-y">
                  {(data?.bySubject ?? []).map((row) => (
                    <li key={row.subject} className="flex items-center gap-4 px-4 py-3 md:px-5">
                      <span className="min-w-0 flex-1 truncate text-sm">{row.subject}</span>
                      <span className="shrink-0 text-xs text-muted-foreground tabular">
                        {pluralize(row.attempts, 'attempt')}
                      </span>
                      <div className="w-28 shrink-0">
                        <Meter
                          value={row.averagePercentage ?? 0}
                          max={100}
                          label={`${row.subject} average ${formatPercent(row.averagePercentage)}`}
                        />
                      </div>
                      <span className="w-14 shrink-0 text-right text-sm tabular">
                        {formatPercent(row.averagePercentage)}
                      </span>
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
          </TabsContent>

          <TabsContent value="students" className="pt-2">
            <TableFrame>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="w-14 pl-4">Rank</TableHead>
                    <TableHead>Student</TableHead>
                    <TableHead className="hidden md:table-cell">Exam</TableHead>
                    <TableHead className="hidden text-right sm:table-cell">Score</TableHead>
                    <TableHead className="w-40 pr-4">Result</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableLoadingRows columns={5} />
                  ) : (data?.topPerformers.length ?? 0) === 0 ? (
                    <TableEmptyRow
                      columns={5}
                      title="No marked attempts yet"
                      description="The highest marked attempts appear here, with the exam each one belongs to."
                    />
                  ) : (
                    (data?.topPerformers ?? []).map((row, index) => (
                      <TableRow key={row.attemptId}>
                        <TableCell className="pl-4 text-muted-foreground tabular">{index + 1}</TableCell>
                        <TableCell className="font-medium">
                          {row.studentName}
                          <span className="block text-xs font-normal text-muted-foreground md:hidden">
                            {row.examTitle}
                          </span>
                        </TableCell>
                        <TableCell className="hidden max-w-[16rem] truncate text-muted-foreground md:table-cell">
                          {row.examTitle ?? '—'}
                        </TableCell>
                        <TableCell className="hidden text-right tabular sm:table-cell">
                          {formatScore(row.score, row.totalMarks)}
                        </TableCell>
                        <TableCell className="pr-4">
                          <AverageCell value={row.percentage} label={row.studentName} />
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableFrame>
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
}

function AverageCell({ value, label }: { value: number | null; label: string }) {
  if (value === null) return <span className="text-muted-foreground">Not marked</span>;
  return (
    <div className="flex items-center gap-3">
      <Meter value={value} max={100} className="w-20" label={`${label}: ${formatPercent(value)}`} />
      <span className="text-sm tabular">{formatPercent(value)}</span>
    </div>
  );
}

function ExamRow({ row, onSelect }: { row: ExamResultRow; onSelect: () => void }) {
  const phase = examPhase({
    status: row.status,
    scheduledStart: row.scheduledStart,
    scheduledEnd: row.scheduledEnd,
  });
  return (
    <TableRow>
      <TableCell className="max-w-[13rem] pl-4 sm:max-w-[22rem]">
        <button
          type="button"
          onClick={onSelect}
          className="block w-full truncate text-left font-medium outline-none hover:underline focus-visible:underline"
        >
          {row.title}
        </button>
        <p className="truncate text-xs text-muted-foreground">
          {[row.subject, row.className].filter(Boolean).join(' · ')}
          {row.passingPercentage != null ? ` · pass ${row.passingPercentage}%` : ''}
        </p>
      </TableCell>
      <TableCell className="hidden md:table-cell">{row.className ?? '—'}</TableCell>
      <TableCell>
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge status={phase}>{phaseLabel(phase)}</StatusBadge>
          {row.reviewStatus === 'pending' && <StatusBadge status="pending">Awaiting approval</StatusBadge>}
        </div>
      </TableCell>
      <TableCell className="text-right tabular">{formatNumber(row.attempts)}</TableCell>
      <TableCell className="pr-4">
        <AverageCell value={row.averagePercentage} label={row.title} />
      </TableCell>
    </TableRow>
  );
}
