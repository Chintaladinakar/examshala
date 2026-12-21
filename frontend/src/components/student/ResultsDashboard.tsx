'use client';

import * as React from 'react';
import Link from 'next/link';
import { ChevronRight, RotateCw } from 'lucide-react';
import { TableEmptyRow, TableFrame, TableLoadingRows } from '@/components/app/data-table';
import { Meter } from '@/components/app/meter';
import { PageHeader } from '@/components/app/page-header';
import { Panel } from '@/components/app/panel';
import { ErrorState } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { SearchInput, Toolbar } from '@/components/app/toolbar';
import { isAwaitingMarks, resultHref, SCORE_TONE } from '@/components/student/results/score';
import { hasEnoughPoints, ScoreTrend } from '@/components/student/results/score-trend';
import { subjectRows, SubjectBreakdown } from '@/components/student/results/subject-breakdown';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useResource } from '@/hooks/use-resource';
import { formatDate, formatPercent, formatScore, pluralize } from '@/lib/format';
import type { StudentResult } from '@/lib/results-service';

const ALL = '__all__';
const PERIODS = [
  { value: ALL, label: 'All time' },
  { value: '30', label: 'Last 30 days' },
  { value: '180', label: 'Last 6 months' },
];

export default function ResultsDashboard() {
  const { data, error, loading, reload } = useResource<StudentResult[]>('/api/results');
  const results = React.useMemo(() => (Array.isArray(data) ? data : []), [data]);

  const [search, setSearch] = React.useState('');
  const [subject, setSubject] = React.useState(ALL);
  const [period, setPeriod] = React.useState(ALL);

  const subjects = React.useMemo(
    () =>
      Array.from(new Set(results.map((r) => r.subject?.trim()).filter((s): s is string => !!s))).sort((a, b) =>
        a.localeCompare(b)
      ),
    [results]
  );

  // Pinned at mount and refreshed when the period changes, so filtering stays
  // pure across re-renders.
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => setNow(Date.now()), [period]);

  const filtered = React.useMemo(() => {
    const term = search.trim().toLowerCase();
    const cutoff = period === ALL ? null : now - Number(period) * 24 * 60 * 60 * 1000;
    return results.filter((r) => {
      if (term && !`${r.title} ${r.subject ?? ''}`.toLowerCase().includes(term)) return false;
      if (subject !== ALL && (r.subject?.trim() ?? '') !== subject) return false;
      if (cutoff !== null) {
        const at = r.completedAt ? new Date(r.completedAt).getTime() : 0;
        if (at < cutoff) return false;
      }
      return true;
    });
  }, [results, search, subject, period, now]);

  const filtersActive = search.trim() !== '' || subject !== ALL || period !== ALL;
  const breakdown = React.useMemo(() => subjectRows(filtered), [filtered]);
  const showTrend = hasEnoughPoints(filtered);

  function clearFilters() {
    setSearch('');
    setSubject(ALL);
    setPeriod(ALL);
  }

  return (
    <>
      <PageHeader
        title="Results"
        description={
          loading
            ? 'Every exam you have sat, with the marks your teachers published.'
            : results.length === 0
              ? 'Marks appear here as soon as your teachers publish them.'
              : `${pluralize(results.length, 'result')} published to you.`
        }
      />

      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search by exam or subject" />
        {subjects.length > 1 && (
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
        )}
        <Select value={period} onValueChange={setPeriod}>
          <SelectTrigger className="w-40" aria-label="Filter by period">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PERIODS.map((p) => (
              <SelectItem key={p.value} value={p.value}>
                {p.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="ghost" size="icon" onClick={() => void reload()} aria-label="Refresh results" className="ml-auto">
          <RotateCw className={loading ? 'animate-spin' : undefined} />
        </Button>
      </Toolbar>

      {error && !loading ? (
        <TableFrame>
          <ErrorState error={error} title="Results didn’t load" onRetry={() => void reload()} />
        </TableFrame>
      ) : (
        <div className="space-y-6">
          <TableFrame>
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-4">Exam</TableHead>
                  <TableHead className="hidden md:table-cell">Subject</TableHead>
                  <TableHead className="hidden sm:table-cell">Date</TableHead>
                  <TableHead>Score</TableHead>
                  <TableHead className="sm:w-40">Result</TableHead>
                  <TableHead className="hidden lg:table-cell">Status</TableHead>
                  <TableHead className="hidden w-12 pr-4 sm:table-cell" aria-label="Open" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableLoadingRows columns={7} />
                ) : filtered.length === 0 ? (
                  filtersActive ? (
                    <TableEmptyRow
                      columns={7}
                      title="No results match these filters"
                      description="Try a different subject or widen the period."
                      action={
                        <Button variant="outline" onClick={clearFilters}>
                          Clear filters
                        </Button>
                      }
                    />
                  ) : (
                    <TableEmptyRow
                      columns={7}
                      title="No results yet"
                      description="When you finish an exam and it is marked, the score, the grade and your teacher's feedback appear here."
                      action={
                        <Button variant="outline" asChild>
                          <Link href="/studentdashboard/exams">Go to exams</Link>
                        </Button>
                      }
                    />
                  )
                ) : (
                  filtered.map((result) => {
                    const awaiting = isAwaitingMarks(result);
                    return (
                      <TableRow key={result.id}>
                        <TableCell className="pl-4">
                          <Link
                            href={resultHref(result)}
                            className="font-medium outline-none hover:underline focus-visible:underline"
                          >
                            {result.title}
                          </Link>
                          <p className="text-xs text-muted-foreground md:hidden">{result.subject ?? '—'}</p>
                        </TableCell>
                        <TableCell className="hidden text-muted-foreground md:table-cell">
                          {result.subject ?? '—'}
                        </TableCell>
                        <TableCell className="hidden text-muted-foreground tabular sm:table-cell">
                          {formatDate(result.completedAt)}
                        </TableCell>
                        <TableCell className="tabular">
                          {awaiting ? (
                            <span className="text-muted-foreground">Awaiting marks</span>
                          ) : (
                            formatScore(result.score, result.totalMarks)
                          )}
                        </TableCell>
                        <TableCell>
                          {result.percentage === null ? (
                            <span className="text-muted-foreground">—</span>
                          ) : (
                            <div className="flex items-center gap-2.5">
                              <Meter
                                value={result.percentage}
                                toneByValue={SCORE_TONE}
                                className="hidden w-16 shrink-0 sm:block"
                                label={`${result.title} score`}
                              />
                              <span className="tabular">{formatPercent(result.percentage)}</span>
                              {result.grade && (
                                <span className="hidden text-xs text-muted-foreground sm:inline">{result.grade}</span>
                              )}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="hidden lg:table-cell">
                          <StatusBadge status={result.status} />
                        </TableCell>
                        <TableCell className="hidden pr-4 sm:table-cell">
                          <Button variant="ghost" size="icon" asChild>
                            <Link href={resultHref(result)} aria-label={`Open ${result.title}`}>
                              <ChevronRight />
                            </Link>
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </TableFrame>

          {!loading && (showTrend || breakdown.length > 1) && (
            <div className="grid gap-6 lg:grid-cols-2">
              {showTrend && (
                <Panel title="Score over time" description="Every marked result in this view, oldest first.">
                  <ScoreTrend results={filtered} />
                </Panel>
              )}
              {breakdown.length > 1 && (
                <Panel title="By subject" description="Average of your marked results." flush>
                  <SubjectBreakdown rows={breakdown} />
                </Panel>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}
