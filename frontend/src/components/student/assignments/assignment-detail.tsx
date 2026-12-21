'use client';

import * as React from 'react';
import Link from 'next/link';
import { ClipboardList, ExternalLink, Lock, Paperclip, Pencil, ShieldAlert } from 'lucide-react';
import { Meter } from '@/components/app/meter';
import { DetailList, Panel, PanelSection } from '@/components/app/panel';
import { PageHeader } from '@/components/app/page-header';
import { EmptyState, ErrorState } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { AssignmentDetailSkeleton } from '@/components/student/assignments/assignments-skeleton';
import { RubricPanel } from '@/components/student/assignments/rubric-panel';
import { SubmissionForm } from '@/components/student/assignments/submission-form';
import {
  assignmentState,
  canRevise,
  canSubmit,
  dueTime,
  fileLabel,
  isLate,
  openableHref,
  rubricAwarded,
  rubricMax,
  type StudentAssignment,
} from '@/components/student/assignments/types';
import { formatCountdown } from '@/components/student/exam/types';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useResource } from '@/hooks/use-resource';
import { AppError } from '@/lib/error-handler';
import { formatDate, formatDateTime, formatScore, pluralize } from '@/lib/format';

const BACK = { href: '/studentdashboard/assignments', label: 'Assignments' };

export function AssignmentDetail({ assignmentId }: { assignmentId: string }) {
  const { data, error, loading, reload } = useResource<StudentAssignment>(
    assignmentId ? `/api/student/assignments/${encodeURIComponent(assignmentId)}` : null
  );
  const [now, setNow] = React.useState(() => Date.now());
  const [revising, setRevising] = React.useState(false);

  React.useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(id);
  }, []);

  if (loading) {
    return (
      <>
        <PageHeader title={<Skeleton className="h-7 w-64 max-w-full" />} back={BACK} />
        <AssignmentDetailSkeleton />
      </>
    );
  }

  if (error) {
    const status = error instanceof AppError ? error.status : undefined;
    if (status === 404) {
      return (
        <>
          <PageHeader title="Assignment" back={BACK} />
          <EmptyState
            bordered
            icon={ClipboardList}
            title="This assignment isn’t yours to open"
            description="It was not set for your class, or it has since been deleted. Everything you have been set is on the assignments screen."
            action={
              <Button asChild variant="outline">
                <Link href={BACK.href}>Back to assignments</Link>
              </Button>
            }
          />
        </>
      );
    }
    if (status === 401 || status === 403) {
      return (
        <>
          <PageHeader title="Assignment" back={BACK} />
          <EmptyState
            bordered
            icon={ShieldAlert}
            title="You can’t read this assignment"
            description="Assignments are only visible to the students they were set for. If you think this is wrong, ask your teacher to check your class."
          />
        </>
      );
    }
    return (
      <>
        <PageHeader title="Assignment" back={BACK} />
        <Panel>
          <ErrorState error={error} title="This assignment didn’t load" onRetry={() => void reload()} />
        </Panel>
      </>
    );
  }

  if (!data) {
    return (
      <>
        <PageHeader title="Assignment" back={BACK} />
        <EmptyState bordered icon={ClipboardList} title="Nothing to show" description="This assignment has no details yet." />
      </>
    );
  }

  const assignment = data;
  const submission = assignment.submission;
  const state = assignmentState(assignment, now);
  const graded = state === 'graded';
  const due = dueTime(assignment);
  const max = assignment.marks ?? (rubricMax(assignment.rubric) || null);
  const awarded = submission?.marksObtained ?? (submission ? rubricAwarded(submission) : null);
  const attachments = assignment.attachments ?? [];

  const revisable = canRevise(assignment, now);
  const dueLine =
    state === 'open'
      ? `${formatDateTime(assignment.dueDate)} · ${formatCountdown(due - now)} left`
      : due < now
        ? `${formatDateTime(assignment.dueDate)} · passed`
        : revisable
          ? `${formatDateTime(assignment.dueDate)} · ${formatCountdown(due - now)} left to change it`
          : formatDateTime(assignment.dueDate);

  async function reloadAfterWrite() {
    setRevising(false);
    await reload();
  }

  return (
    <>
      <PageHeader
        title={assignment.title}
        description={[assignment.subject, assignment.className].filter(Boolean).join(' · ') || undefined}
        back={BACK}
        actions={
          graded ? (
            <StatusBadge status="graded" />
          ) : state === 'submitted' ? (
            <StatusBadge status="submitted">Handed in</StatusBadge>
          ) : state === 'overdue' ? (
            <StatusBadge tone="danger">Not handed in</StatusBadge>
          ) : (
            <StatusBadge tone="info">Open</StatusBadge>
          )
        }
      />

      <div className="space-y-6">
        <Panel flush>
          <PanelSection title="Instructions">
            <p className="whitespace-pre-wrap text-sm leading-relaxed">{assignment.description}</p>
          </PanelSection>
          <PanelSection>
            <DetailList
              items={[
                { label: 'Subject', value: assignment.subject || '—' },
                { label: 'Class', value: assignment.className || '—' },
                { label: 'Set by', value: assignment.teacherName || '—' },
                { label: 'Due', value: dueLine },
                { label: 'Out of', value: max ? pluralize(max, 'mark') : 'Marks not set' },
                {
                  label: 'Marked against',
                  value: assignment.rubric
                    ? `${pluralize(assignment.rubric.criteria.length, 'criterion', 'criteria')}, ${pluralize(rubricMax(assignment.rubric), 'point')}`
                    : 'No rubric; your teacher marks the work as a whole',
                },
              ]}
            />
          </PanelSection>
        </Panel>

        {attachments.length > 0 && (
          <Panel title="From your teacher" description="Files and links attached to this assignment." flush>
            <ul className="divide-y">
              {attachments.map((item, i) => {
                const href = openableHref(item);
                return (
                  <li key={`${item}-${i}`} className="flex items-center gap-3 px-4 py-3 md:px-5">
                    <Paperclip aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                    {href ? (
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-w-0 flex-1 truncate text-sm outline-none hover:underline focus-visible:underline"
                      >
                        {fileLabel(item)}
                      </a>
                    ) : (
                      <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground" title={item}>
                        {fileLabel(item)} — not available to open
                      </span>
                    )}
                    {href && <ExternalLink aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />}
                  </li>
                );
              })}
            </ul>
          </Panel>
        )}

        {graded && submission && (
          <Panel
            title="Your mark"
            description={
              submission.reviewedByName
                ? `Marked by ${submission.reviewedByName}${submission.reviewedAt ? ` on ${formatDate(submission.reviewedAt)}` : ''}.`
                : submission.reviewedAt
                  ? `Marked on ${formatDate(submission.reviewedAt)}.`
                  : undefined
            }
          >
            <div className="space-y-3">
              <p className="text-2xl font-semibold tracking-[-0.03em] tabular">{formatScore(awarded, max)}</p>
              {max ? <Meter value={awarded} max={max} label="Your score" /> : null}
            </div>
            {submission.feedbackComment ? (
              <div className="mt-5 space-y-1.5 border-t pt-4">
                <h3 className="text-sm font-medium">Teacher’s feedback</h3>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                  {submission.feedbackComment}
                </p>
              </div>
            ) : (
              <p className="mt-5 border-t pt-4 text-sm text-muted-foreground">
                Your teacher left no written feedback on this one.
              </p>
            )}
          </Panel>
        )}

        <Panel
          title="Your submission"
          description={
            submission
              ? `Handed in ${formatDateTime(submission.submittedAt)}${isLate(assignment, submission) ? ', after the due date' : ''}.`
              : state === 'overdue'
                ? 'Nothing was handed in before the due date.'
                : 'Write your answer and hand it in. Text only.'
          }
          action={
            revisable && !revising ? (
              <Button type="button" variant="outline" size="sm" onClick={() => setRevising(true)}>
                <Pencil />
                Revise
              </Button>
            ) : null
          }
        >
          {submission && !revising && (
            <div className="space-y-4">
              {submission.textSubmission ? (
                <p className="whitespace-pre-wrap text-sm leading-relaxed">{submission.textSubmission}</p>
              ) : (
                <p className="text-sm text-muted-foreground">You handed this in without any written answer.</p>
              )}

              {/* What you handed in. `attachments` carries the real filename for each
                  stored file; an id the server could not resolve is counted below rather
                  than shown as a link that cannot open. */}
              {submission.attachments.length > 0 && (
                <ul className="space-y-1.5 border-t pt-4">
                  {submission.attachments.map((file) => (
                    <li key={file.id} className="flex items-center gap-2 text-sm">
                      <Paperclip aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
                      <a
                        href={`/api/submissions/${submission.id}/files/${file.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-w-0 truncate outline-none hover:underline focus-visible:underline"
                      >
                        {file.name}
                      </a>
                      <ExternalLink aria-hidden="true" className="size-3 shrink-0 text-muted-foreground" />
                    </li>
                  ))}
                </ul>
              )}
              {submission.uploadedFiles.length > submission.attachments.length && (
                <p className="border-t pt-4 text-xs text-muted-foreground">
                  {`${submission.uploadedFiles.length - submission.attachments.length === 1 ? 'One file' : `${submission.uploadedFiles.length - submission.attachments.length} files`} you handed in earlier cannot be opened any more.`}
                </p>
              )}

              {!revisable && (
                <p className="flex items-start gap-2 border-t pt-4 text-xs text-muted-foreground">
                  <Lock aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                  <span>
                    {graded
                      ? 'This has been marked, so it can no longer be changed.'
                      : 'The due date has passed, so this can no longer be changed.'}
                  </span>
                </p>
              )}
            </div>
          )}

          {submission && revising && (
            <SubmissionForm
              assignment={assignment}
              mode="revise"
              onDone={() => void reloadAfterWrite()}
              onCancel={() => setRevising(false)}
            />
          )}

          {!submission && canSubmit(assignment, now) && (
            <SubmissionForm assignment={assignment} mode="create" onDone={() => void reloadAfterWrite()} />
          )}

          {!submission && !canSubmit(assignment, now) && (
            <div className="space-y-1.5">
              <p className="text-sm">The due date passed on {formatDateTime(assignment.dueDate)}.</p>
              <p className="text-sm text-muted-foreground">
                Submissions close at the due date, so this one can no longer be handed in here. Speak to{' '}
                {assignment.teacherName || 'your teacher'} if you need to.
              </p>
            </div>
          )}
        </Panel>

        {assignment.rubric && assignment.rubric.criteria.length > 0 && (
          <RubricPanel rubric={assignment.rubric} submission={submission} graded={graded} />
        )}
      </div>
    </>
  );
}
