'use client';

import * as React from 'react';
import Link from 'next/link';
import { FileText } from 'lucide-react';
import { phaseLabel, scheduleLabel } from '@/components/school/exams/exam-model';
import { assignmentPhase, type TestAssignment } from '@/components/school/exams/test-assignment';
import { PageHeader } from '@/components/app/page-header';
import { DetailList, Panel } from '@/components/app/panel';
import { EmptyState, ErrorState } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useResource } from '@/hooks/use-resource';
import { formatDate, formatDuration } from '@/lib/format';

/**
 * One assigned test, read-only: the API has no endpoint to edit a test, and
 * attempts belong to the student screens. Older links used the test id, so
 * both the assignment id and the test id resolve here.
 */
export default function TestDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = React.use(params);
  const { data, error, loading, reload } = useResource<TestAssignment[]>('/api/tutor/exams');

  const assignment = React.useMemo(() => {
    const list = Array.isArray(data) ? data : [];
    return list.find((a) => a.id === id) ?? list.find((a) => a.Test?.id === id) ?? null;
  }, [data, id]);

  if (loading) {
    return (
      <>
        <PageHeader title="Test" back={{ href: '/tests', label: 'Tests' }} />
        <Panel>
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-4 w-full" />
            ))}
          </div>
        </Panel>
      </>
    );
  }

  if (error) {
    return (
      <>
        <PageHeader title="Test" back={{ href: '/tests', label: 'Tests' }} />
        <Panel flush>
          <ErrorState error={error} title="This test didn’t load" onRetry={() => void reload()} />
        </Panel>
      </>
    );
  }

  if (!assignment) {
    return (
      <>
        <PageHeader title="Test" back={{ href: '/tests', label: 'Tests' }} />
        <EmptyState
          bordered
          icon={FileText}
          title="This test isn’t assigned to this workspace"
          description="It may have been removed, or the link points at an older assessment. Exams replaced tests."
          action={
            <Button asChild variant="outline">
              <Link href="/exams">Go to exams</Link>
            </Button>
          }
        />
      </>
    );
  }

  const phase = assignmentPhase(assignment);

  return (
    <>
      <PageHeader
        title={assignment.Test?.title ?? 'Untitled test'}
        description="Assessment from the earlier version of EDUsphere. It can be read but not changed."
        back={{ href: '/tests', label: 'Tests' }}
      >
        <StatusBadge status={phase}>{phase === 'draft' ? 'Not ready' : phaseLabel(phase)}</StatusBadge>
      </PageHeader>

      <div className="space-y-6">
        <Panel title="Details">
          <DetailList
            items={[
              { label: 'Duration', value: formatDuration(assignment.Test?.duration ?? null) },
              {
                label: 'Window',
                value:
                  assignment.scheduleWindowStart || assignment.scheduleWindowEnd
                    ? scheduleLabel({
                        scheduledStart: assignment.scheduleWindowStart,
                        scheduledEnd: assignment.scheduleWindowEnd,
                      })
                    : 'No window set',
              },
              { label: 'Assigned by', value: assignment.assignedByName || '—' },
              { label: 'Assigned', value: formatDate(assignment.assignedAt) },
              { label: 'Ready for students', value: assignment.isReady ? 'Yes' : 'No' },
            ]}
          />
        </Panel>

        {assignment.Test?.instructions && (
          <Panel title="Instructions">
            <p className="text-sm whitespace-pre-wrap">{assignment.Test.instructions}</p>
          </Panel>
        )}

        {assignment.tutorInstructions && (
          <Panel title="Note from the person who assigned it">
            <p className="text-sm whitespace-pre-wrap">{assignment.tutorInstructions}</p>
          </Panel>
        )}
      </div>
    </>
  );
}
