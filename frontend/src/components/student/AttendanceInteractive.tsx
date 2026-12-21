'use client';

import * as React from 'react';
import { CalendarCheck, ChevronLeft, ChevronRight } from 'lucide-react';
import { Meter } from '@/components/app/meter';
import { Panel, PanelSection } from '@/components/app/panel';
import { EmptyState } from '@/components/app/states';
import { StatStrip } from '@/components/app/stat-strip';
import { StatusBadge } from '@/components/app/status-badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { formatNumber, formatPercent } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { StudentAttendanceData, StudentAttendanceRecord } from '@/lib/student/data';

const ALL = '__all__';
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Attendance dates carry no time of day, so they are keyed by their UTC date. */
function dayKey(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
}

function keyFor(year: number, monthIndex: number, day: number): string {
  return new Date(Date.UTC(year, monthIndex, day)).toISOString().slice(0, 10);
}

/** Worst status of the day decides the day's mark: absent, then late, then present. */
const SEVERITY: Record<string, number> = { absent: 4, late: 3, half_day: 2, leave: 2, present: 1 };

function worstStatus(records: StudentAttendanceRecord[]): string {
  return records.reduce((worst, r) => ((SEVERITY[r.status] ?? 0) > (SEVERITY[worst] ?? 0) ? r.status : worst), records[0]?.status ?? '');
}

function dotClass(status: string): string {
  if (status === 'present') return 'bg-success';
  if (status === 'absent') return 'bg-destructive';
  if (status === 'late') return 'bg-warning';
  if (status === 'half_day' || status === 'leave') return 'bg-info';
  return 'bg-muted-foreground';
}

export function AttendanceInteractive({ data }: { data: StudentAttendanceData }) {
  const [classFilter, setClassFilter] = React.useState(ALL);

  const records = React.useMemo(
    () => (classFilter === ALL ? data.records : data.records.filter((r) => r.classId === classFilter)),
    [data.records, classFilter]
  );

  const byDay = React.useMemo(() => {
    const map = new Map<string, StudentAttendanceRecord[]>();
    for (const r of records) {
      const key = dayKey(r.date);
      if (!key) continue;
      const list = map.get(key);
      if (list) list.push(r);
      else map.set(key, [r]);
    }
    return map;
  }, [records]);

  const latest = React.useMemo(() => {
    const keys = Array.from(byDay.keys()).sort();
    return keys[keys.length - 1];
  }, [byDay]);

  const [cursor, setCursor] = React.useState<{ year: number; month: number } | null>(null);
  const month = React.useMemo(() => {
    if (cursor) return cursor;
    const base = latest ? new Date(`${latest}T00:00:00Z`) : new Date();
    return { year: base.getUTCFullYear(), month: base.getUTCMonth() };
  }, [cursor, latest]);

  const marked = data.totalRecords;
  const presentCount = records.filter((r) => r.status === 'present').length;
  const lateCount = records.filter((r) => r.status === 'late').length;
  const absentCount = records.filter((r) => r.status === 'absent').length;

  const rate =
    classFilter === ALL
      ? data.overallAttendanceRate
      : (data.byClass.find((c) => c.classId === classFilter)?.attendanceRate ?? null);

  if (marked === 0) {
    return (
      <Panel flush>
        <EmptyState
          icon={CalendarCheck}
          title="No attendance marked yet"
          description="Once your teachers start marking the register, every session shows up here with your running rate."
        />
      </Panel>
    );
  }

  const monthLabel = new Date(Date.UTC(month.year, month.month, 1)).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const daysInMonth = new Date(Date.UTC(month.year, month.month + 1, 0)).getUTCDate();
  // Monday-first grid.
  const firstWeekday = (new Date(Date.UTC(month.year, month.month, 1)).getUTCDay() + 6) % 7;
  const cells: Array<number | null> = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  const monthDays = Array.from({ length: daysInMonth }, (_, i) => keyFor(month.year, month.month, i + 1))
    .filter((key) => byDay.has(key))
    .reverse();

  function shiftMonth(delta: number) {
    const next = new Date(Date.UTC(month.year, month.month + delta, 1));
    setCursor({ year: next.getUTCFullYear(), month: next.getUTCMonth() });
  }

  return (
    <div className="space-y-6">
      {data.byClass.length > 1 && (
        <Select value={classFilter} onValueChange={setClassFilter}>
          <SelectTrigger className="w-full sm:w-56" aria-label="Filter by class">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All classes</SelectItem>
            {data.byClass.map((c) => (
              <SelectItem key={c.classId} value={c.classId}>
                {c.className}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      <Panel title="Overall attendance" description={`${formatNumber(records.length)} sessions marked`}>
        <div className="flex items-baseline justify-between gap-4">
          <p className="text-2xl font-semibold tracking-[-0.03em] tabular">{formatPercent(rate, 1)}</p>
          <p className="text-xs text-muted-foreground tabular">
            {formatNumber(presentCount)} present · {formatNumber(lateCount)} late · {formatNumber(absentCount)} absent
          </p>
        </div>
        <Meter
          className="mt-3"
          value={rate ?? 0}
          toneByValue={{ danger: 60, warning: 75 }}
          label={`Attendance ${formatPercent(rate, 1)}`}
        />
        {rate !== null && rate < 75 && (
          <p className={cn('mt-2 text-xs', rate < 60 ? 'text-destructive' : 'text-warning')}>
            {rate < 60
              ? 'Well below the 75% most schools require. Talk to your class teacher.'
              : 'Below the 75% most schools require.'}
          </p>
        )}
      </Panel>

      <StatStrip
        stats={[
          { label: 'Sessions marked', value: formatNumber(records.length) },
          { label: 'Present', value: formatNumber(presentCount) },
          { label: 'Late', value: formatNumber(lateCount) },
          { label: 'Absent', value: formatNumber(absentCount) },
        ]}
      />

      {data.byClass.length > 0 && (
        <Panel title="By class" flush>
          <ul className="divide-y">
            {data.byClass.map((c) => (
              <li key={c.classId} className="px-4 py-3.5 md:px-5">
                <div className="flex items-baseline justify-between gap-4">
                  <p className="min-w-0 truncate text-sm font-medium">{c.className}</p>
                  <p className="shrink-0 text-sm tabular">{formatPercent(c.attendanceRate, 1)}</p>
                </div>
                <Meter
                  className="mt-2"
                  value={c.attendanceRate ?? 0}
                  toneByValue={{ danger: 60, warning: 75 }}
                  label={`${c.className} attendance`}
                />
                <p className="mt-1.5 text-xs text-muted-foreground tabular">
                  {formatNumber(c.presentCount)} present of {formatNumber(c.total)} marked
                </p>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel
        title={monthLabel}
        description="Every session your teachers marked this month"
        flush
        action={
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon-sm" aria-label="Previous month" onClick={() => shiftMonth(-1)}>
              <ChevronLeft />
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label="Next month" onClick={() => shiftMonth(1)}>
              <ChevronRight />
            </Button>
          </div>
        }
      >
        <div className="p-4 md:p-5">
          <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground">
            {WEEKDAYS.map((d) => (
              <div key={d} className="pb-1">
                {d.slice(0, 1)}
                <span className="hidden sm:inline">{d.slice(1)}</span>
              </div>
            ))}
            {cells.map((day, i) => {
              if (day === null) return <div key={`pad-${i}`} />;
              const key = keyFor(month.year, month.month, day);
              const dayRecords = byDay.get(key);
              const status = dayRecords ? worstStatus(dayRecords) : null;
              return (
                <div
                  key={key}
                  className={cn(
                    'flex min-h-11 flex-col items-center justify-center gap-1 rounded-md py-1.5',
                    dayRecords && 'bg-muted/50'
                  )}
                  title={
                    dayRecords
                      ? dayRecords.map((r) => `${r.className}: ${r.status.replace('_', ' ')}`).join(', ')
                      : undefined
                  }
                >
                  <span className={cn('tabular', dayRecords ? 'text-foreground' : 'text-muted-foreground/60')}>
                    {day}
                  </span>
                  {status && <span aria-hidden className={cn('size-1.5 rounded-full', dotClass(status))} />}
                </div>
              );
            })}
          </div>
        </div>

        {monthDays.length === 0 ? (
          <PanelSection>
            <p className="py-2 text-sm text-muted-foreground">No sessions were marked in {monthLabel}.</p>
          </PanelSection>
        ) : (
          <ul className="divide-y border-t">
            {monthDays.map((key) => {
              const dayRecords = byDay.get(key)!;
              const date = new Date(`${key}T00:00:00Z`);
              return (
                <li key={key} className="flex items-start justify-between gap-4 px-4 py-3 md:px-5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">
                      {date.toLocaleDateString('en-IN', {
                        weekday: 'short',
                        day: 'numeric',
                        month: 'short',
                        timeZone: 'UTC',
                      })}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {dayRecords.map((r) => r.className).join(', ')}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap justify-end gap-1.5">
                    {dayRecords.map((r) => (
                      <StatusBadge key={r.id} status={r.status} />
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}
