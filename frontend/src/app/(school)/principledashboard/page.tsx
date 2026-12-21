'use client';

import * as React from 'react';
import { RotateCw } from 'lucide-react';
import { PageHeader } from '@/components/app/page-header';
import { Panel } from '@/components/app/panel';
import { StatStrip } from '@/components/app/stat-strip';
import { ErrorState, ListSkeleton, StatSkeleton } from '@/components/app/states';
import { AnnouncementsPanel } from '@/components/school/dashboard/announcements';
import {
  AttendanceTodayPanel,
  AttentionPanel,
  PerformanceOverviewPanel,
  RecentActivityPanel,
  SetupChecklistPanel,
  TeacherActivityPanel,
  TodayClassesPanel,
  setupSteps,
  type AttentionItem,
} from '@/components/school/dashboard/panels';
import type { DashboardData } from '@/components/school/dashboard/types';
import { useSchool } from '@/components/shell/school-shell';
import { Button } from '@/components/ui/button';
import { useResource } from '@/hooks/use-resource';
import { api } from '@/lib/api';
import { formatDate, formatNumber, formatPercent } from '@/lib/format';


type Queues = {
  admissions: number | null;
  leave: number | null;
  questions: number | null;
  exams: number | null;
};

const EMPTY_QUEUES: Queues = {
  admissions: null,
  leave: null,
  questions: null,
  exams: null,
};

/**
 * Counts the queues a principal clears: admission requests, leave requests and
 * assessments waiting for approval. Each call degrades on its own, so one
 * failing endpoint never hides the rest of the dashboard.
 */
function useQueues(reloadKey: number): Queues {
  const [queues, setQueues] = React.useState<Queues>(EMPTY_QUEUES);

  React.useEffect(() => {
    let cancelled = false;

    async function run() {
      const [admissions, leave, questions, exams] = await Promise.all([
        api.get<{ id: string }[]>('/api/principal/join-request').catch(() => null),
        api.get<{ id: string }[]>('/api/leave/all?status=pending').catch(() => null),
        // The count endpoint, not a page of rows: this used to fetch up to 100 questions
        // just to measure the queue, and could say no more than "at least 100" at the cap.
        api.get<{ total: number }>('/api/questions/count?reviewStatus=pending').catch(() => null),
        api.get<{ id: string; reviewStatus?: string }[]>('/api/exams').catch(() => null),
      ]);
      if (cancelled) return;
      setQueues({
        admissions: Array.isArray(admissions) ? admissions.length : null,
        leave: Array.isArray(leave) ? leave.length : null,
        questions: typeof questions?.total === 'number' ? questions.total : null,
        exams: Array.isArray(exams) ? exams.filter((e) => e.reviewStatus === 'pending').length : null,
      });
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  return queues;
}

export default function PrincipalDashboardPage() {
  const { workspace } = useSchool();
  const { data, error, loading, refreshing, reload } = useResource<DashboardData>('/api/tutor/dashboard');
  const [reloadKey, setReloadKey] = React.useState(0);
  const queues = useQueues(reloadKey);

  // Rendered after mount so the server and the client agree on first paint.
  const [today, setToday] = React.useState<string | null>(null);
  React.useEffect(() => {
    setToday(formatDate(new Date(), { weekday: 'long', day: 'numeric', month: 'long' }));
  }, []);

  const refresh = React.useCallback(() => {
    setReloadKey((k) => k + 1);
    void reload();
  }, [reload]);

  const overview = data?.workspaceOverview ?? null;
  const performance = data?.performanceOverview;

  const attention: AttentionItem[] = [
    {
      key: 'admissions',
      label: 'Admission requests',
      hint: 'People waiting to join this workspace',
      count: queues.admissions,
      href: '/principal/join-requests',
    },
    {
      key: 'leave',
      label: 'Leave requests',
      hint: 'Awaiting your decision',
      count: queues.leave,
      href: '/principal/leave',
    },
    {
      key: 'questions',
      label: 'Questions awaiting approval',
      hint: 'Submitted to the question bank',
      count: queues.questions,
      href: '/principal/question-bank',
    },
    {
      key: 'exams',
      label: 'Exams awaiting approval',
      hint: 'Built by teachers, not yet approved',
      count: queues.exams,
      href: '/principal/exams',
    },
  ];

  const stats = overview
    ? [
        { label: 'Students', value: formatNumber(overview.totalStudents), href: '/principal/students' },
        { label: 'Teachers', value: formatNumber(overview.totalTeachers), href: '/principal/teachers' },
        { label: 'Classes', value: formatNumber(overview.totalClasses), href: '/classes' },
        { label: 'Active exams', value: formatNumber(overview.activeExams), href: '/principal/exams' },
        { label: 'Average score', value: formatPercent(performance?.averageScore ?? null, 0) },
        { label: 'Pass rate', value: formatPercent(performance?.passPercentage ?? null, 0) },
      ]
    : [];

  const checklist = overview ? setupSteps(overview, data?.announcements.length ?? 0) : [];
  const workspaceIsNew = overview ? overview.totalClasses === 0 || overview.totalTeachers === 0 : false;

  return (
    <>
      <PageHeader
        title="Overview"
        description={[workspace?.name, today].filter(Boolean).join(' · ') || 'Your workspace at a glance'}
        actions={
          <Button
            variant="ghost"
            size="icon"
            onClick={refresh}
            disabled={loading}
            aria-label="Refresh dashboard"
          >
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
          {overview && workspaceIsNew && <SetupChecklistPanel steps={checklist} />}

          <AttentionPanel items={attention} />

          {stats.length > 0 && <StatStrip stats={stats} />}

          <div className="grid min-w-0 gap-6 lg:grid-cols-3">
            <div className="min-w-0 space-y-6 lg:col-span-2">
              <TodayClassesPanel classes={data.upcomingClasses} timetableHref="/principal/timetable" />
              <AnnouncementsPanel
                announcements={data.announcements}
                canPublish
                allHref="/principal/announcements"
                onPublished={reload}
              />
            </div>
            <div className="space-y-6">
              <AttendanceTodayPanel summary={data.attendanceSummary} />
              <RecentActivityPanel feed={data.recentActivityFeed} logHref="/logs" />
            </div>
          </div>

          {performance && <PerformanceOverviewPanel overview={performance} resultsHref="/principal/results" />}

          {data.teacherActivitySummary && <TeacherActivityPanel teachers={data.teacherActivitySummary} />}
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
            <ListSkeleton rows={4} />
          </Panel>
        </div>
      </div>
    </div>
  );
}
