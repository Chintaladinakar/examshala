'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, FileText, RotateCw } from 'lucide-react';
import { phaseLabel, scheduleLabel } from '@/components/school/exams/exam-model';
import { assignmentPhase, type TestAssignment } from '@/components/school/exams/test-assignment';
import { TableEmptyRow, TableFrame, TableLoadingRows } from '@/components/app/data-table';
import { PageHeader } from '@/components/app/page-header';
import { ErrorState } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useResource } from '@/hooks/use-resource';
import { formatDate, formatDuration, pluralize } from '@/lib/format';

/**
 * Tests are the assessment format EDUsphere used before exams. They can be
 * read and scheduled by whoever assigned them, but nothing in the API creates
 * or edits one, so this screen only reports what exists.
 */
export default function TestsPage() {
  const { data, error, loading, reload } = useResource<TestAssignment[]>('/api/tutor/exams');
  const assignments = React.useMemo(() => (Array.isArray(data) ? data : []), [data]);
  const columns = 5;

  return (
    <>
      <PageHeader
        title="Tests"
        description={
          loading
            ? 'Assessments from the earlier version of EDUsphere.'
            : `${pluralize(assignments.length, 'test')} assigned to this workspace. New assessments are built in Exams.`
        }
        actions={
          <>
            <Button variant="ghost" size="icon" onClick={() => void reload()} aria-label="Refresh">
              <RotateCw className={loading ? 'animate-spin' : undefined} />
            </Button>
            <Button asChild variant="outline">
              <Link href="/exams">
                Go to exams
                <ArrowRight />
              </Link>
            </Button>
          </>
        }
      />

      {error && !loading ? (
        <TableFrame>
          <ErrorState error={error} onRetry={() => void reload()} />
        </TableFrame>
      ) : (
        <TableFrame>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">Test</TableHead>
                <TableHead className="hidden md:table-cell">Assigned by</TableHead>
                <TableHead className="hidden lg:table-cell">Window</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Duration</TableHead>
                <TableHead className="pr-4">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableLoadingRows columns={columns} />
              ) : assignments.length === 0 ? (
                <TableEmptyRow
                  columns={columns}
                  title="No tests assigned"
                  description="Tests came from an earlier version of EDUsphere and can no longer be created. Build an exam instead: questions from your bank, a schedule, and results in one place."
                  action={
                    <Button asChild>
                      <Link href="/exams">
                        <FileText />
                        Go to exams
                      </Link>
                    </Button>
                  }
                />
              ) : (
                assignments.map((a) => {
                  const phase = assignmentPhase(a);
                  return (
                    <TableRow key={a.id}>
                      <TableCell className="max-w-[18rem] pl-4">
                        <Link
                          href={`/tests/${a.id}`}
                          className="block truncate font-medium outline-none hover:underline focus-visible:underline"
                        >
                          {a.Test?.title ?? 'Untitled test'}
                        </Link>
                        <p className="truncate text-xs text-muted-foreground">
                          Assigned {formatDate(a.assignedAt)}
                          <span className="md:hidden">{a.assignedByName ? ` by ${a.assignedByName}` : ''}</span>
                          <span className="sm:hidden"> · {formatDuration(a.Test?.duration ?? null)}</span>
                        </p>
                      </TableCell>
                      <TableCell className="hidden md:table-cell">{a.assignedByName || '—'}</TableCell>
                      <TableCell className="hidden text-xs text-muted-foreground lg:table-cell">
                        {a.scheduleWindowStart || a.scheduleWindowEnd
                          ? scheduleLabel({ scheduledStart: a.scheduleWindowStart, scheduledEnd: a.scheduleWindowEnd })
                          : 'No window set'}
                      </TableCell>
                      <TableCell className="hidden text-right tabular sm:table-cell">
                        {formatDuration(a.Test?.duration ?? null)}
                      </TableCell>
                      <TableCell className="pr-4">
                        <StatusBadge status={phase}>{phase === 'draft' ? 'Not ready' : phaseLabel(phase)}</StatusBadge>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableFrame>
      )}
    </>
  );
}
