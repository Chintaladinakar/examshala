'use client';

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { Users } from 'lucide-react';
import type { Exam, ExamResults } from '@/components/school/exams/exam-model';
import { TableFrame } from '@/components/app/data-table';
import { Meter } from '@/components/app/meter';
import { Panel } from '@/components/app/panel';
import { StatStrip } from '@/components/app/stat-strip';
import { EmptyState, ErrorState } from '@/components/app/states';
import { Skeleton } from '@/components/ui/skeleton';
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatNumber, formatPercent, formatScore } from '@/lib/format';

const BANDS = [
  { label: '0–20', min: 0, max: 20 },
  { label: '21–40', min: 20, max: 40 },
  { label: '41–60', min: 40, max: 60 },
  { label: '61–80', min: 60, max: 80 },
  { label: '81–100', min: 80, max: 100.01 },
];

const chartConfig = {
  count: { label: 'Students', color: 'var(--chart-1)' },
} satisfies ChartConfig;

/**
 * How one exam went: the figures the API returns, the spread of scores, and
 * every submitted attempt in rank order.
 */
export function ExamResultsView({
  exam,
  results,
  loading,
  error,
  onRetry,
}: {
  exam: Exam;
  results: ExamResults | null;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
}) {
  const leaderboard = results?.leaderboard ?? [];
  const passMark = exam.passingPercentage ?? null;

  const scored = leaderboard.filter((r) => r.percentage !== null);
  const passed = passMark === null ? null : scored.filter((r) => (r.percentage ?? 0) >= passMark).length;

  const distribution = BANDS.map((band) => ({
    label: band.label,
    count: scored.filter((r) => (r.percentage ?? 0) >= band.min && (r.percentage ?? 0) < band.max).length,
  }));

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border md:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-3 bg-card p-4 md:p-5">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-7 w-16" />
            </div>
          ))}
        </div>
        <Panel title="Score distribution">
          <Skeleton className="h-48 w-full" />
        </Panel>
      </div>
    );
  }

  if (error) {
    return (
      <Panel flush>
        <ErrorState error={error} title="Results didn’t load" onRetry={onRetry} />
      </Panel>
    );
  }

  if (!results || results.attemptCount === 0) {
    return (
      <Panel flush>
        <EmptyState
          icon={Users}
          title="No attempts yet"
          description={
            exam.status === 'published'
              ? 'Scores appear here as students submit. Nobody has finished this exam yet.'
              : 'Publish the exam so students in this class can sit it. Their scores appear here.'
          }
        />
      </Panel>
    );
  }

  return (
    <div className="space-y-6">
      <StatStrip
        stats={[
          { label: 'Attempts', value: formatNumber(results.attemptCount) },
          { label: 'Average', value: formatPercent(results.average) },
          { label: 'Highest', value: formatPercent(results.highest) },
          passMark === null
            ? { label: 'Lowest', value: formatPercent(results.lowest) }
            : {
                label: 'Passed',
                value: `${formatNumber(passed ?? 0)} / ${formatNumber(scored.length)}`,
                hint: `Pass mark ${passMark}%`,
              },
        ]}
      />

      <Panel title="Score distribution" description="Students in each band of the exam total.">
        <ChartContainer config={chartConfig} className="aspect-auto h-48 w-full">
          <BarChart data={distribution} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} />
            <YAxis allowDecimals={false} width={24} tickLine={false} axisLine={false} />
            <ChartTooltip cursor={false} content={<ChartTooltipContent indicator="line" />} />
            <Bar dataKey="count" fill="var(--color-count)" radius={[4, 4, 0, 0]} maxBarSize={64} />
          </BarChart>
        </ChartContainer>
      </Panel>

      <TableFrame>
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-14 pl-4">Rank</TableHead>
              <TableHead>Student</TableHead>
              <TableHead className="hidden sm:table-cell">Score</TableHead>
              <TableHead className="w-44 pr-4">Result</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {leaderboard.map((row) => {
              const pct = row.percentage;
              const failed = passMark !== null && pct !== null && pct < passMark;
              return (
                <TableRow key={row.studentId}>
                  <TableCell className="pl-4 text-muted-foreground tabular">{row.rank}</TableCell>
                  <TableCell className="font-medium">
                    {row.name}
                    <span className="block text-xs font-normal text-muted-foreground sm:hidden tabular">
                      {formatScore(row.score, row.totalMarks)}
                    </span>
                  </TableCell>
                  <TableCell className="hidden tabular sm:table-cell">{formatScore(row.score, row.totalMarks)}</TableCell>
                  <TableCell className="pr-4">
                    <div className="flex items-center gap-3">
                      <Meter
                        value={pct ?? 0}
                        max={100}
                        tone={failed ? 'danger' : 'default'}
                        className="w-20"
                        label={`${row.name} scored ${formatPercent(pct)}`}
                      />
                      <span className="tabular text-sm">{formatPercent(pct)}</span>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableFrame>
    </div>
  );
}
