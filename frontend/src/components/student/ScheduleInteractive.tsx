'use client';

import * as React from 'react';
import Link from 'next/link';
import { CalendarDays } from 'lucide-react';
import { Panel } from '@/components/app/panel';
import { EmptyState, ListSkeleton } from '@/components/app/states';
import { StatStrip } from '@/components/app/stat-strip';
import { StatusBadge, type Tone } from '@/components/app/status-badge';
import { SearchInput, Toolbar } from '@/components/app/toolbar';
import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { formatDate, formatNumber, formatTime } from '@/lib/format';
import { useMounted } from '@/lib/use-mounted';
import type { StudentScheduleData, StudentScheduleEvent } from '@/lib/student/data';

type Filter = 'all' | 'Exam' | 'Assignment';

const STATUS_TONE: Record<StudentScheduleEvent['status'], Tone> = {
  Live: 'info',
  Upcoming: 'neutral',
  Completed: 'success',
  Missed: 'danger',
};

function dayLabel(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date not set';
  const today = new Date();
  const diffDays = Math.round(
    (new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime() -
      new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) /
      86_400_000
  );
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Tomorrow';
  if (diffDays === -1) return 'Yesterday';
  return formatDate(date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

export function ScheduleInteractive({ data }: { data: StudentScheduleData }) {
  // Events are grouped under "Today" / "Tomorrow" / a date, and that label is both the
  // heading and the group key — so it decides how many sections there are and what they
  // contain. It is read off the local clock, which the server does not share, so the whole
  // list waits for the client rather than being rendered twice and disagreeing.
  const mounted = useMounted();
  // The backend also returns "Live Class" events generated from a hardcoded
  // weekly pattern with a placeholder meeting link, so they are left out.
  const events = React.useMemo(
    () => data.events.filter((e) => e.type === 'Exam' || e.type === 'Assignment'),
    [data.events]
  );

  const [filter, setFilter] = React.useState<Filter>('all');
  const [search, setSearch] = React.useState('');

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return events.filter((e) => {
      if (filter !== 'all' && e.type !== filter) return false;
      if (!q) return true;
      return `${e.title} ${e.metadata.subject ?? ''} ${e.metadata.assignedBy ?? ''}`.toLowerCase().includes(q);
    });
  }, [events, filter, search]);

  const groups = React.useMemo(() => {
    const map = new Map<string, StudentScheduleEvent[]>();
    for (const e of filtered) {
      const label = dayLabel(e.dateTime);
      const list = map.get(label);
      if (list) list.push(e);
      else map.set(label, [e]);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const upcomingExams = events.filter((e) => e.type === 'Exam' && (e.status === 'Upcoming' || e.status === 'Live')).length;
  const openAssignments = events.filter((e) => e.type === 'Assignment' && e.status === 'Upcoming').length;
  const missed = events.filter((e) => e.status === 'Missed').length;

  if (!mounted) {
    return (
      <Panel flush>
        <ListSkeleton rows={5} />
      </Panel>
    );
  }

  if (events.length === 0) {
    return (
      <Panel flush>
        <EmptyState
          icon={CalendarDays}
          title="Nothing scheduled"
          description="Exams your teachers assign and assignments with a due date appear here, soonest first."
          action={
            <Button variant="outline" asChild>
              <Link href="/studentdashboard/exams">Go to exams</Link>
            </Button>
          }
        />
      </Panel>
    );
  }

  return (
    <div className="space-y-6">
      <StatStrip
        stats={[
          { label: 'Exams to sit', value: formatNumber(upcomingExams) },
          { label: 'Assignments open', value: formatNumber(openAssignments) },
          { label: 'Missed', value: formatNumber(missed) },
        ]}
      />

      <div>
        <Toolbar>
          <SearchInput value={search} onChange={setSearch} placeholder="Search by title or subject" />
          <ToggleGroup
            type="single"
            value={filter}
            onValueChange={(v) => setFilter((v as Filter) || 'all')}
            variant="outline"
            aria-label="Filter by type"
          >
            <ToggleGroupItem value="all">All</ToggleGroupItem>
            <ToggleGroupItem value="Exam">Exams</ToggleGroupItem>
            <ToggleGroupItem value="Assignment">Assignments</ToggleGroupItem>
          </ToggleGroup>
        </Toolbar>

        <Panel flush>
          {filtered.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title="Nothing matches"
              description="No scheduled item matches these filters."
              action={
                <Button
                  variant="ghost"
                  onClick={() => {
                    setSearch('');
                    setFilter('all');
                  }}
                >
                  Clear filters
                </Button>
              }
            />
          ) : (
            <div className="divide-y">
              {groups.map(([label, items]) => (
                <section key={label}>
                  <h2 className="bg-muted/30 px-4 py-2 text-xs font-medium text-muted-foreground md:px-5">{label}</h2>
                  <ul className="divide-y">
                    {items.map((e) => (
                      <li key={e.id} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center md:px-5">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="min-w-0 truncate text-sm font-medium">{e.title}</p>
                            <StatusBadge tone={STATUS_TONE[e.status]}>{e.status}</StatusBadge>
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {e.type === 'Assignment' ? 'Due ' : ''}
                            {formatTime(e.dateTime)}
                            {e.type === 'Exam' && e.duration ? ` · ${e.duration} min` : ''}
                            {e.metadata.subject ? ` · ${e.metadata.subject}` : ''}
                            {e.metadata.assignedBy ? ` · ${e.metadata.assignedBy}` : ''}
                          </p>
                        </div>
                        <div className="shrink-0">
                          {e.type === 'Exam' ? (
                            e.status === 'Completed' ? (
                              <Button variant="outline" size="sm" asChild>
                                <Link href="/studentdashboard/results">See result</Link>
                              </Button>
                            ) : e.status === 'Missed' ? (
                              <span className="text-xs text-muted-foreground">Window closed</span>
                            ) : (
                              <Button variant={e.status === 'Live' ? 'default' : 'outline'} size="sm" asChild>
                                <Link href="/studentdashboard/exams">{e.status === 'Live' ? 'Start exam' : 'View exam'}</Link>
                              </Button>
                            )
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              {e.status === 'Completed' ? 'Submitted' : e.status === 'Missed' ? 'Past due' : 'Not submitted'}
                            </span>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
