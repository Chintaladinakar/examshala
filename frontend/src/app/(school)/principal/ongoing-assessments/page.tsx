'use client';

import * as React from 'react';
import { AlertTriangle, CalendarClock, RotateCw } from 'lucide-react';
import { toast } from 'sonner';
import { examTypeLabel, scheduleLabel } from '@/components/school/exams/exam-model';
import { LiveExamSheet } from '@/components/school/oversight/live-exam-sheet';
import {
  PHASE_LABEL,
  PHASE_TONE,
  type LiveExam,
  type LivePhase,
  type OngoingAssessments,
} from '@/components/school/oversight/oversight-model';
import { AsOf } from '@/components/school/oversight/oversight-shared';
import { PrincipalOnly } from '@/components/school/people/people-shared';
import { TableEmptyRow, TableFrame, TableLoadingRows } from '@/components/app/data-table';
import { Meter } from '@/components/app/meter';
import { PageHeader } from '@/components/app/page-header';
import { StatStrip } from '@/components/app/stat-strip';
import { ErrorState, StatSkeleton } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { SearchInput, Toolbar } from '@/components/app/toolbar';
import { useSchool } from '@/components/shell/school-shell';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '@/lib/api';
import { serverErrorMessage } from '@/lib/error-handler';
import { formatDuration, formatNumber, formatTime, pluralize } from '@/lib/format';

const ALL = '__all__';
const REFRESH_MS = 30_000;

const PHASES: LivePhase[] = ['live', 'scheduled', 'closed'];

export default function PrincipalOngoingAssessmentsPage() {
  const { principalMode } = useSchool();

  const [data, setData] = React.useState<OngoingAssessments | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState<unknown>(null);

  const [search, setSearch] = React.useState('');
  const [phase, setPhase] = React.useState<string>('live');
  const [auto, setAuto] = React.useState(false);
  const [openExamId, setOpenExamId] = React.useState<string | null>(null);

  const load = React.useCallback(async (mode: 'full' | 'silent' = 'full') => {
    if (mode === 'full') setLoading(true);
    else setRefreshing(true);
    try {
      const next = await api.get<OngoingAssessments>('/api/principal/ongoing-assessments');
      setData(next);
      setError(null);
    } catch (err) {
      if (mode === 'full') setError(err);
      else toast.error(serverErrorMessage(err, 'load'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  React.useEffect(() => {
    if (principalMode) void load('full');
    else setLoading(false);
  }, [principalMode, load]);

  React.useEffect(() => {
    if (!auto || !principalMode) return;
    const id = window.setInterval(() => void load('silent'), REFRESH_MS);
    return () => window.clearInterval(id);
  }, [auto, principalMode, load]);

  const exams = React.useMemo(() => data?.exams ?? [], [data]);

  const live = React.useMemo(() => exams.filter((e) => e.phase === 'live'), [exams]);

  const totals = React.useMemo(
    () =>
      live.reduce(
        (acc, exam) => ({
          writing: acc.writing + exam.inProgress,
          submitted: acc.submitted + exam.submitted,
          violations: acc.violations + exam.violations,
        }),
        { writing: 0, submitted: 0, violations: 0 }
      ),
    [live]
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return exams.filter((exam) => {
      const matchText =
        !q ||
        `${exam.title} ${exam.className ?? ''} ${exam.subject ?? ''} ${exam.createdByName ?? ''}`
          .toLowerCase()
          .includes(q);
      const matchPhase = phase === ALL || exam.phase === phase;
      return matchText && matchPhase;
    });
  }, [exams, search, phase]);

  const openExam = openExamId ? (exams.find((e) => e.id === openExamId) ?? null) : null;
  const columns = 6;

  if (!principalMode) {
    return <PrincipalOnly title="Ongoing assessments" what="Watching live exams" />;
  }

  return (
    <>
      <PageHeader
        title="Ongoing assessments"
        description="Exams that are open across the institution right now: who is writing, who has handed in, and anything the exam window flagged."
        actions={
          <>
            <AsOf at={data?.asOf} className="mr-1 hidden sm:inline" />
            <Button
              variant="outline"
              onClick={() => void load('silent')}
              disabled={loading || refreshing}
              aria-label="Refresh now"
            >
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
            { label: 'Live exams', value: formatNumber(live.length) },
            { label: 'Writing now', value: formatNumber(totals.writing) },
            { label: 'Handed in', value: formatNumber(totals.submitted) },
            {
              label: 'Violations',
              value: formatNumber(totals.violations),
              hint: totals.violations > 0 ? 'Students who left the exam window' : undefined,
              trend: totals.violations > 0 ? 'down' : undefined,
            },
          ]}
        />
      )}

      <Toolbar className="mt-6">
        <SearchInput value={search} onChange={setSearch} placeholder="Search exam, class or teacher" />
        <Select value={phase} onValueChange={setPhase}>
          <SelectTrigger className="w-44" aria-label="Filter by state">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PHASES.map((p) => (
              <SelectItem key={p} value={p}>
                {PHASE_LABEL[p]}
              </SelectItem>
            ))}
            <SelectItem value={ALL}>All of these</SelectItem>
          </SelectContent>
        </Select>
        <div className="ml-auto flex items-center gap-2">
          <Switch id="auto-refresh" checked={auto} onCheckedChange={setAuto} />
          <label htmlFor="auto-refresh" className="text-xs text-muted-foreground select-none" title="Reloads every 30 seconds">
            Auto-refresh
          </label>
        </div>
      </Toolbar>

      <AsOf at={data?.asOf} className="mb-2 block sm:hidden" />

      {error && !loading ? (
        <TableFrame>
          <ErrorState error={error} title="This didn’t load" onRetry={() => void load('full')} />
        </TableFrame>
      ) : (
        <TableFrame>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">Exam</TableHead>
                <TableHead className="hidden md:table-cell">Window</TableHead>
                <TableHead className="w-56">Handed in</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Writing</TableHead>
                <TableHead className="text-right">Violations</TableHead>
                <TableHead className="w-12 pr-4" aria-label="Details" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableLoadingRows columns={columns} />
              ) : filtered.length === 0 ? (
                search.trim() !== '' ? (
                  <TableEmptyRow
                    columns={columns}
                    title="No exams match"
                    description="Try a different search, or widen the state filter."
                    action={
                      <Button
                        variant="ghost"
                        onClick={() => {
                          setSearch('');
                          setPhase(ALL);
                        }}
                      >
                        Clear filters
                      </Button>
                    }
                  />
                ) : phase === 'live' ? (
                  <TableEmptyRow
                    columns={columns}
                    title="Nothing is running right now"
                    description={
                      exams.some((e) => e.phase === 'scheduled')
                        ? 'An exam appears here as soon as its window opens. There are exams scheduled for later.'
                        : 'An exam appears here as soon as its window opens, with every attempt as it happens.'
                    }
                    action={
                      exams.some((e) => e.phase === 'scheduled') ? (
                        <Button variant="outline" onClick={() => setPhase('scheduled')}>
                          <CalendarClock />
                          See what is scheduled
                        </Button>
                      ) : undefined
                    }
                  />
                ) : (
                  <TableEmptyRow
                    columns={columns}
                    title={phase === 'scheduled' ? 'Nothing is scheduled' : 'Nothing has closed this week'}
                    description={
                      phase === 'scheduled'
                        ? 'Published exams with a start time in the future appear here.'
                        : 'Exams whose window closed in the last seven days appear here.'
                    }
                  />
                )
              ) : (
                filtered.map((exam) => <ExamRow key={exam.id} exam={exam} onOpen={() => setOpenExamId(exam.id)} />)
              )}
            </TableBody>
          </Table>
        </TableFrame>
      )}

      <LiveExamSheet exam={openExam} onOpenChange={(open) => !open && setOpenExamId(null)} />
    </>
  );
}

function ExamRow({ exam, onOpen }: { exam: LiveExam; onOpen: () => void }) {
  const denominator = exam.enrolled || exam.attempts.length;
  return (
    <TableRow>
      <TableCell className="max-w-[13rem] pl-4 sm:max-w-[20rem]">
        <button
          type="button"
          onClick={onOpen}
          className="block w-full truncate text-left font-medium outline-none hover:underline focus-visible:underline"
        >
          {exam.title}
        </button>
        <p className="truncate text-xs text-muted-foreground">
          {[exam.className, examTypeLabel(exam.examType), exam.subject, formatDuration(exam.durationMinutes)]
            .filter(Boolean)
            .join(' · ')}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-1.5 md:hidden">
          <StatusBadge tone={PHASE_TONE[exam.phase]}>{PHASE_LABEL[exam.phase]}</StatusBadge>
          {exam.phase === 'live' && exam.scheduledEnd && (
            <span className="text-xs text-muted-foreground">until {formatTime(exam.scheduledEnd)}</span>
          )}
        </div>
      </TableCell>

      <TableCell className="hidden md:table-cell">
        <StatusBadge tone={PHASE_TONE[exam.phase]}>{PHASE_LABEL[exam.phase]}</StatusBadge>
        <p className="mt-1 text-xs text-muted-foreground">{scheduleLabel(exam)}</p>
      </TableCell>

      <TableCell>
        <div className="space-y-1.5">
          <Meter
            value={exam.submitted}
            max={denominator || 1}
            label={`${exam.submitted} of ${denominator} handed in`}
          />
          <span className="block text-xs text-muted-foreground tabular">
            {formatNumber(exam.submitted)} of {formatNumber(denominator)} students
            {exam.notStarted > 0 && exam.phase !== 'closed' ? ` · ${formatNumber(exam.notStarted)} not started` : ''}
          </span>
        </div>
      </TableCell>

      <TableCell className="hidden text-right tabular sm:table-cell">
        {exam.inProgress > 0 ? formatNumber(exam.inProgress) : <span className="text-muted-foreground">0</span>}
      </TableCell>

      <TableCell className="text-right tabular">
        {exam.violations === 0 ? (
          <span className="text-muted-foreground">0</span>
        ) : (
          <span
            className="inline-flex items-center gap-1 text-warning"
            title={`${pluralize(exam.violations, 'violation')} across ${pluralize(exam.flagged, 'student')}`}
          >
            <AlertTriangle className="size-3.5" />
            {formatNumber(exam.violations)}
          </span>
        )}
      </TableCell>

      <TableCell className="pr-4 text-right">
        <Button variant="ghost" size="sm" onClick={onOpen}>
          Students
        </Button>
      </TableCell>
    </TableRow>
  );
}
