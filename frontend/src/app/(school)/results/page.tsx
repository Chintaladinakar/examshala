'use client';

import * as React from 'react';
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { RotateCw } from 'lucide-react';
import { TableEmptyRow, TableFrame, TableLoadingRows } from '@/components/app/data-table';
import { Meter } from '@/components/app/meter';
import { PageHeader } from '@/components/app/page-header';
import { DetailList, Panel } from '@/components/app/panel';
import { StatStrip } from '@/components/app/stat-strip';
import { ErrorState, StatSkeleton } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { SearchInput, Toolbar } from '@/components/app/toolbar';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useResource } from '@/hooks/use-resource';
import { initialsFor } from '@/lib/client-auth';
import { formatDate, formatDuration, formatNumber, formatPercent, formatScore, pluralize } from '@/lib/format';

type ResultRow = {
  id: string;
  examId: string;
  subject: string;
  score: number;
  totalMarks: number;
  percentage: number;
  grade: string;
  status: string;
  feedback: string | null;
  timeTaken: number | null;
  createdAt: string;
  student: { id: string; name: string; email: string };
};

const ALL = '__all__';

const chartConfig = {
  average: { label: 'Average %', color: 'var(--chart-1)' },
} satisfies ChartConfig;

export default function ResultsPage() {
  const { data, error, loading, reload } = useResource<ResultRow[]>('/api/tutor/results');
  const results = React.useMemo(() => (Array.isArray(data) ? data : []), [data]);

  const [search, setSearch] = React.useState('');
  const [subject, setSubject] = React.useState(ALL);
  const [selected, setSelected] = React.useState<ResultRow | null>(null);

  const subjects = React.useMemo(
    () => Array.from(new Set(results.map((r) => r.subject).filter(Boolean))).sort((a, b) => a.localeCompare(b)),
    [results]
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return results.filter((r) => {
      const matchText = !q || `${r.student?.name ?? ''} ${r.student?.email ?? ''} ${r.subject}`.toLowerCase().includes(q);
      const matchSubject = subject === ALL || r.subject === subject;
      return matchText && matchSubject;
    });
  }, [results, search, subject]);

  const summary = React.useMemo(() => {
    if (results.length === 0) return { students: 0, average: null as number | null, highest: null as number | null };
    const students = new Set(results.map((r) => r.student?.id).filter(Boolean)).size;
    const percentages = results.map((r) => r.percentage).filter((p) => typeof p === 'number' && !Number.isNaN(p));
    const average = percentages.length > 0 ? percentages.reduce((a, b) => a + b, 0) / percentages.length : null;
    const highest = percentages.length > 0 ? Math.max(...percentages) : null;
    return { students, average, highest };
  }, [results]);

  const bySubject = React.useMemo(() => {
    const map = new Map<string, { total: number; count: number }>();
    for (const r of results) {
      if (typeof r.percentage !== 'number' || Number.isNaN(r.percentage)) continue;
      const key = r.subject || 'Unspecified';
      const entry = map.get(key) ?? { total: 0, count: 0 };
      entry.total += r.percentage;
      entry.count += 1;
      map.set(key, entry);
    }
    return Array.from(map.entries())
      .map(([name, v]) => ({ subject: name, average: Math.round((v.total / v.count) * 10) / 10 }))
      .sort((a, b) => b.average - a.average)
      .slice(0, 8);
  }, [results]);

  const filtersActive = search.trim() !== '' || subject !== ALL;
  const columns = 6;

  return (
    <>
      <PageHeader
        title="Results"
        description="Marks recorded for students in your classes. Scores from a single exam are on that exam’s results tab."
      />

      {loading ? (
        <StatSkeleton count={3} />
      ) : (
        <StatStrip
          stats={[
            { label: 'Results recorded', value: formatNumber(results.length) },
            { label: 'Students', value: formatNumber(summary.students) },
            { label: 'Average', value: formatPercent(summary.average) },
          ]}
        />
      )}

      {!loading && !error && bySubject.length > 1 && (
        <Panel title="Average by subject" description="Across every recorded result." className="mt-6">
          <ChartContainer config={chartConfig} className="aspect-auto h-48 w-full">
            <BarChart data={bySubject} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="subject" tickLine={false} axisLine={false} tickMargin={8} />
              <YAxis domain={[0, 100]} width={44} tickLine={false} axisLine={false} unit="%" />
              <ChartTooltip cursor={false} content={<ChartTooltipContent indicator="line" />} />
              <Bar dataKey="average" fill="var(--color-average)" radius={[4, 4, 0, 0]} maxBarSize={56} />
            </BarChart>
          </ChartContainer>
        </Panel>
      )}

      <Toolbar className="mt-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search by student or subject" />
        <Select value={subject} onValueChange={setSubject}>
          <SelectTrigger className="w-44" aria-label="Filter by subject">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All subjects</SelectItem>
            {subjects.map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="ghost" size="icon" onClick={() => void reload()} aria-label="Refresh" className="ml-auto">
          <RotateCw className={loading ? 'animate-spin' : undefined} />
        </Button>
      </Toolbar>

      {error && !loading ? (
        <TableFrame>
          <ErrorState error={error} onRetry={() => void reload()} />
        </TableFrame>
      ) : (
        <TableFrame>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">Student</TableHead>
                <TableHead className="hidden sm:table-cell">Subject</TableHead>
                <TableHead>Score</TableHead>
                <TableHead className="w-40">Result</TableHead>
                <TableHead className="hidden md:table-cell">Status</TableHead>
                <TableHead className="hidden pr-4 lg:table-cell">Recorded</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableLoadingRows columns={columns} />
              ) : filtered.length === 0 ? (
                filtersActive ? (
                  <TableEmptyRow
                    columns={columns}
                    title="No results match"
                    description="Try a different name, or clear the subject filter."
                    action={
                      <Button
                        variant="ghost"
                        onClick={() => {
                          setSearch('');
                          setSubject(ALL);
                        }}
                      >
                        Clear filters
                      </Button>
                    }
                  />
                ) : (
                  <TableEmptyRow
                    columns={columns}
                    title="No results recorded yet"
                    description="Results appear here once marks are recorded for a student in one of your classes."
                  />
                )
              ) : (
                filtered.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="pl-4">
                      <button
                        type="button"
                        onClick={() => setSelected(r)}
                        className="flex w-full items-center gap-3 text-left outline-none focus-visible:underline"
                      >
                        <Avatar className="size-7 rounded-md">
                          <AvatarFallback className="rounded-md text-[11px]">
                            {initialsFor(r.student?.name ?? '')}
                          </AvatarFallback>
                        </Avatar>
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{r.student?.name ?? 'Unknown student'}</span>
                          <span className="block truncate text-xs text-muted-foreground sm:hidden">{r.subject}</span>
                        </span>
                      </button>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">{r.subject}</TableCell>
                    <TableCell className="tabular">{formatScore(r.score, r.totalMarks)}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Meter
                          value={r.percentage}
                          max={100}
                          className="w-16"
                          label={`${r.student?.name ?? 'Student'} scored ${formatPercent(r.percentage)}`}
                        />
                        <span className="tabular text-sm">{formatPercent(r.percentage)}</span>
                      </div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <StatusBadge status={r.status} />
                    </TableCell>
                    <TableCell className="hidden pr-4 text-muted-foreground lg:table-cell">{formatDate(r.createdAt)}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableFrame>
      )}

      {!loading && !error && filtered.length > 0 && (
        <p className="mt-3 text-xs text-muted-foreground">
          {pluralize(filtered.length, 'result')} shown
          {summary.highest !== null ? `, best ${formatPercent(summary.highest)}` : ''}.
        </p>
      )}

      <Sheet open={selected !== null} onOpenChange={(open) => !open && setSelected(null)}>
        <SheetContent className="w-full gap-0 sm:max-w-md!">
          {selected && (
            <>
              <SheetHeader className="border-b p-4 md:p-5">
                <SheetTitle>{selected.student?.name ?? 'Student'}</SheetTitle>
                <SheetDescription>
                  {selected.subject} · {formatDate(selected.createdAt)}
                </SheetDescription>
              </SheetHeader>
              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 md:p-5">
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-2xl font-semibold tracking-[-0.03em] tabular">
                      {formatScore(selected.score, selected.totalMarks)}
                    </span>
                    <span className="text-sm text-muted-foreground tabular">{formatPercent(selected.percentage)}</span>
                  </div>
                  <Meter
                    value={selected.percentage}
                    max={100}
                    label={`Scored ${formatPercent(selected.percentage)}`}
                  />
                </div>
                <DetailList
                  items={[
                    { label: 'Email', value: selected.student?.email || '—' },
                    { label: 'Grade', value: selected.grade && selected.grade !== '—' ? selected.grade : 'Not graded' },
                    { label: 'Status', value: <StatusBadge status={selected.status} /> },
                    { label: 'Time taken', value: selected.timeTaken ? formatDuration(selected.timeTaken) : '—' },
                    { label: 'Recorded', value: formatDate(selected.createdAt) },
                  ]}
                />
                {selected.feedback && (
                  <div className="space-y-1.5">
                    <h3 className="text-sm font-medium">Feedback</h3>
                    <p className="text-sm whitespace-pre-wrap text-muted-foreground">{selected.feedback}</p>
                  </div>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
