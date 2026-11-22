'use client';

import * as React from 'react';
import { RotateCw } from 'lucide-react';
import { PageHeader } from '@/components/app/page-header';
import { Panel } from '@/components/app/panel';
import { StatStrip } from '@/components/app/stat-strip';
import { ErrorState, ListSkeleton, StatSkeleton } from '@/components/app/states';
import { AnnouncementsPanel } from '@/components/school/dashboard/announcements';
import {
  AttendanceTodayByClassPanel,
  PendingGradingPanel,
  TodayClassesPanel,
  UpcomingExamsPanel,
  type MarkingRow,
  type UpcomingExam,
} from '@/components/school/dashboard/panels';
import type { DashboardData } from '@/components/school/dashboard/types';
import { useSchool } from '@/components/shell/school-shell';
import { Button } from '@/components/ui/button';
import { useResource } from '@/hooks/use-resource';
import { api } from '@/lib/api';
import { formatDate, formatNumber } from '@/lib/format';

type ExamRow = {
  id: string;
  title: string;
  status: string;
  scheduledStart: string | null;
  Class?: { id: string; name: string } | null;
  _count?: { examQuestions?: number };
};

type AttendanceDay = { students: { attendance: { status: string } | null }[] };

function countStatus(students: AttendanceDay['students'], status: string): number {
  return students.filter((s) => (s.attendance?.status ?? '').toLowerCase() === status).length;
}

function yyyyMmDd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Exams scheduled to start from now on, soonest first. */
function useUpcomingExams(reloadKey: number) {
  const [exams, setExams] = React.useState<UpcomingExam[]>([]);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .get<ExamRow[]>('/api/exams')
      .then((rows) => {
        if (cancelled) return;
        const now = Date.now();
        const upcoming = (Array.isArray(rows) ? rows : [])
          .filter((e) => e.scheduledStart && new Date(e.scheduledStart).getTime() >= now)
          .sort(
            (a, b) => new Date(a.scheduledStart!).getTime() - new Date(b.scheduledStart!).getTime()
          )
          .slice(0, 5)
          .map((e) => ({
            id: e.id,
            title: e.title,
            status: e.status,
            className: e.Class?.name ?? null,
            scheduledStart: e.scheduledStart,
            questionCount: e._count?.examQuestions ?? 0,
          }));
        setExams(upcoming);
      })
      .catch(() => {
        if (!cancelled) setExams([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  return { exams, loading };
}

/** Today's roster for each class the signed-in teacher takes. */
function useAttendanceToMark(reloadKey: number) {
  const [rows, setRows] = React.useState<MarkingRow[]>([]);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);

    async function run() {
      const classes = await api.get<{ id: string; name: string }[]>('/api/classes').catch(() => null);
      if (cancelled) return;
      if (!Array.isArray(classes) || classes.length === 0) {
        setRows([]);
        setLoading(false);
        return;
      }
      const date = yyyyMmDd(new Date());
      const results = await Promise.all(
        classes.slice(0, 10).map(async (c) => {
          const day = await api
            .get<AttendanceDay>(`/api/attendance?classId=${encodeURIComponent(c.id)}&date=${encodeURIComponent(date)}`)
            .catch(() => null);
          if (!day || !Array.isArray(day.students)) return null;
          return {
            classId: c.id,
            className: c.name,
            total: day.students.length,
            present: countStatus(day.students, 'present'),
            absent: countStatus(day.students, 'absent'),
            late: countStatus(day.students, 'late'),
          } satisfies MarkingRow;
        })
      );
      if (cancelled) return;
      setRows(results.filter((r): r is MarkingRow => r !== null && r.total > 0));
      setLoading(false);
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  return { rows, loading };
}

export default function TeacherDashboardPage() {
  const { workspace, isPrincipal } = useSchool();
  const { data, error, loading, refreshing, reload } = useResource<DashboardData>('/api/tutor/dashboard');
  const [reloadKey, setReloadKey] = React.useState(0);
  const { exams, loading: examsLoading } = useUpcomingExams(reloadKey);
  const { rows: marking, loading: markingLoading } = useAttendanceToMark(reloadKey);

  const [today, setToday] = React.useState<string | null>(null);
  React.useEffect(() => {
    setToday(formatDate(new Date(), { weekday: 'long', day: 'numeric', month: 'long' }));
  }, []);

  const refresh = React.useCallback(() => {
    setReloadKey((k) => k + 1);
    void reload();
  }, [reload]);

  const stats = data
    ? [
        { label: 'Your classes', value: formatNumber(data.stats.assignedClasses), href: '/classes' },
        { label: 'Students', value: formatNumber(data.stats.assignedStudents), href: '/students' },
        { label: 'Assignments', value: formatNumber(data.stats.totalAssignments), href: '/assignments' },
        {
          label: 'Awaiting grading',
          value: formatNumber(data.stats.pendingGrading),
          href: '/assignments',
        },
      ]
    : [];

  const description =
    [workspace?.name, today].filter(Boolean).join(' · ') ||
    (isPrincipal ? 'Your teaching view' : 'Your classes at a glance');

  return (
    <>
      <PageHeader
        title="Overview"
        description={isPrincipal ? `${description} · Teaching view` : description}
        actions={
          <Button variant="ghost" size="icon" onClick={refresh} disabled={loading} aria-label="Refresh dashboard">
            <RotateCw className={loading || refreshing ? 'animate-spin' : undefined} />
          </Button>
        }
      />

      {loading ? (
        <DashboardSkeleton />
      ) : error ? (
        <Panel>
          <ErrorState error={error} title="The dashboard didn’t load" onRetry={refresh} />
        </Panel>
      ) : data ? (
        <div className="space-y-6">
          <StatStrip stats={stats} />

          <div className="grid min-w-0 gap-6 lg:grid-cols-3">
            <div className="min-w-0 space-y-6 lg:col-span-2">
              <TodayClassesPanel classes={data.upcomingClasses} timetableHref="/calendar" timetableLabel="Calendar" />
              <PendingGradingPanel rows={data.pendingGradingList} />
              <UpcomingExamsPanel exams={exams} loading={examsLoading} />
            </div>
            <div className="space-y-6">
              <AttendanceTodayByClassPanel rows={marking} loading={markingLoading} />
              <AnnouncementsPanel announcements={data.announcements} canPublish={false} onPublished={reload} />
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard">
      <StatSkeleton count={4} />
      <div className="grid min-w-0 gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Panel flush>
            <ListSkeleton rows={4} />
          </Panel>
          <Panel flush>
            <ListSkeleton rows={3} />
          </Panel>
        </div>
        <div className="space-y-6">
          <Panel flush>
            <ListSkeleton rows={3} />
          </Panel>
          <Panel flush>
            <ListSkeleton rows={3} />
          </Panel>
        </div>
      </div>
    </div>
  );
}
