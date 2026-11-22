'use client';

import * as React from 'react';
import { ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { Meter } from '@/components/app/meter';
import { StatusBadge } from '@/components/app/status-badge';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { getUserFriendlyErrorMessage } from '@/lib/error-handler';
import { fileSize, formatDateTime, formatNumber } from '@/lib/format';
import {
  PLAGIARISM_LABELS,
  PLAGIARISM_STATUSES,
  isLate,
  type Assignment,
  type Rubric,
  type Submission,
  type SubmissionRow,
} from './types';

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="border-t px-4 py-4">
      <div className="mb-3 space-y-0.5">
        <h3 className="text-sm font-medium">{title}</h3>
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  );
}

/**
 * Grading surface for one submission: rubric scoring, the overall mark with
 * feedback, and the plagiarism flag. Each block saves on its own endpoint.
 */
export function GradeSheet({
  row,
  assignment,
  rubric,
  onOpenChange,
  onUpdated,
}: {
  /** `null` closes the sheet. */
  row: SubmissionRow | null;
  assignment: Assignment;
  rubric: Rubric | null;
  onOpenChange: (open: boolean) => void;
  onUpdated: (studentId: string, submission: Submission) => void;
}) {
  const submission = row?.submission ?? null;

  const [points, setPoints] = React.useState<Record<string, string>>({});
  const [comments, setComments] = React.useState<Record<string, string>>({});
  const [marks, setMarks] = React.useState('');
  const [feedback, setFeedback] = React.useState('');
  const [plagiarismStatus, setPlagiarismStatus] = React.useState('not_checked');
  const [plagiarismScore, setPlagiarismScore] = React.useState('');
  const [busy, setBusy] = React.useState<'rubric' | 'grade' | 'plagiarism' | null>(null);

  const submissionId = submission?.id ?? null;

  // Reload the drafts whenever a different submission is opened.
  React.useEffect(() => {
    if (!submission) return;
    setPoints({});
    setComments({});
    setMarks(submission.marksObtained != null ? String(submission.marksObtained) : '');
    setFeedback(submission.feedbackComment ?? '');
    setPlagiarismStatus(submission.plagiarismStatus ?? 'not_checked');
    setPlagiarismScore(submission.plagiarismScore != null ? String(submission.plagiarismScore) : '');
  }, [submissionId, submission]);

  const rubricTotal = React.useMemo(() => {
    if (!rubric) return 0;
    return rubric.criteria.reduce((sum, c) => sum + (Number(points[c.id]) || 0), 0);
  }, [rubric, points]);
  const rubricMax = rubric?.criteria.reduce((sum, c) => sum + c.maxPoints, 0) ?? 0;

  async function saveRubric() {
    if (!rubric || !submissionId || !row) return;
    const scores = rubric.criteria
      .filter((c) => (points[c.id] ?? '').trim() !== '')
      .map((c) => ({
        criterionId: c.id,
        points: Number(points[c.id]),
        comment: comments[c.id]?.trim() || undefined,
      }));
    if (scores.length === 0) {
      toast.error('Enter points for at least one criterion.');
      return;
    }
    const overMax = rubric.criteria.find(
      (c) => (points[c.id] ?? '').trim() !== '' && Number(points[c.id]) > c.maxPoints
    );
    if (overMax) {
      toast.error(`${overMax.title} is out of ${overMax.maxPoints} points.`);
      return;
    }
    setBusy('rubric');
    try {
      const res = await api.patch<{ submission: Submission }>(
        `/api/assignments/submissions/${submissionId}/rubric-score`,
        { scores }
      );
      toast.success('Rubric score saved');
      if (res?.submission) {
        onUpdated(row.studentId, res.submission);
        setMarks(res.submission.marksObtained != null ? String(res.submission.marksObtained) : '');
      }
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: 'update' }));
    } finally {
      setBusy(null);
    }
  }

  async function saveGrade() {
    if (!submissionId || !row) return;
    const value = marks.trim();
    if (value !== '' && (!Number.isFinite(Number(value)) || Number(value) < 0)) {
      toast.error('Marks must be zero or more.');
      return;
    }
    if (value !== '' && assignment.marks != null && Number(value) > assignment.marks) {
      toast.error(`This assignment is marked out of ${assignment.marks}.`);
      return;
    }
    setBusy('grade');
    try {
      const updated = await api.patch<Submission>(`/api/assignments/submissions/${submissionId}/grade`, {
        marksObtained: value === '' ? undefined : Number(value),
        feedbackComment: feedback.trim() === '' ? undefined : feedback.trim(),
      });
      toast.success(`Grade saved for ${row.name}`);
      onUpdated(row.studentId, updated);
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: 'update' }));
    } finally {
      setBusy(null);
    }
  }

  async function savePlagiarism() {
    if (!submissionId || !row) return;
    const score = plagiarismScore.trim();
    if (score !== '' && (!Number.isFinite(Number(score)) || Number(score) < 0 || Number(score) > 100)) {
      toast.error('Similarity must be between 0 and 100.');
      return;
    }
    setBusy('plagiarism');
    try {
      const updated = await api.patch<Submission>(`/api/assignments/submissions/${submissionId}/plagiarism`, {
        plagiarismStatus,
        ...(score === '' ? {} : { plagiarismScore: Number(score) }),
      });
      toast.success('Plagiarism check updated');
      onUpdated(row.studentId, updated);
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: 'update' }));
    } finally {
      setBusy(null);
    }
  }

  // What the student attached, with the names the server resolved. Anything in
  // `uploadedFiles` without a resolved file is counted but not offered as a link: those
  // are rows from before submissions stored real uploads, and nothing can serve them.
  const files = submission?.attachments ?? [];
  const unopenable = Math.max(0, (submission?.uploadedFiles?.length ?? 0) - files.length);
  const late = submission ? isLate(submission, assignment.dueDate) : false;

  return (
    <Sheet open={row !== null} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <SheetContent className="w-full! max-w-[34rem]! gap-0 overflow-y-auto p-0">
        <SheetHeader className="px-4 pt-4 pb-3">
          <SheetTitle>{row?.name ?? 'Submission'}</SheetTitle>
          <SheetDescription>
            {row?.email}
            {submission ? ` · submitted ${formatDateTime(submission.submittedAt)}` : ''}
          </SheetDescription>
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {submission ? <StatusBadge status={submission.status} /> : <StatusBadge tone="neutral">Not submitted</StatusBadge>}
            {late && submission?.status !== 'late' && <StatusBadge tone="warning">Late</StatusBadge>}
            {submission?.plagiarismStatus === 'flagged' && <StatusBadge tone="danger">Plagiarism flagged</StatusBadge>}
          </div>
        </SheetHeader>

        {!submission ? (
          <Section title="Nothing handed in yet">
            <p className="text-sm text-muted-foreground">
              {row?.isMissing
                ? 'The deadline has passed and this student has not submitted. Grading opens once they hand something in.'
                : 'Grading opens once this student hands something in.'}
            </p>
          </Section>
        ) : (
          <>
            <Section title="What the student handed in">
              {submission.textSubmission ? (
                <p className="text-sm whitespace-pre-wrap">{submission.textSubmission}</p>
              ) : (
                <p className="text-sm text-muted-foreground">No written answer.</p>
              )}
              {files.length > 0 && (
                <ul className="mt-3 divide-y rounded-lg border text-sm">
                  {files.map((file) => (
                    <li key={file.id} className="flex items-center justify-between gap-3 px-3 py-2">
                      <span className="min-w-0 flex-1 truncate">
                        {file.name}
                        {file.sizeBytes ? (
                          <span className="ml-2 text-xs text-muted-foreground tabular">{fileSize(file.sizeBytes)}</span>
                        ) : null}
                      </span>
                      <Button variant="ghost" size="sm" asChild>
                        <a
                          href={`/api/submissions/${submission.id}/files/${file.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Open
                          <ExternalLink />
                        </a>
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
              {unopenable > 0 && (
                <p className="mt-2 text-xs text-muted-foreground">
                  {`${formatNumber(unopenable)} ${unopenable === 1 ? 'file was' : 'files were'} handed in before attachments were stored on the server, so ${unopenable === 1 ? 'it' : 'they'} cannot be opened.`}
                </p>
              )}
            </Section>

            {rubric && (
              <Section
                title={rubric.title}
                description="Points you enter replace the saved score for that criterion and set the total mark."
              >
                <div className="space-y-3">
                  {rubric.criteria.map((c) => (
                    <div key={c.id} className="space-y-2">
                      <div className="flex items-center justify-between gap-3">
                        <label htmlFor={`criterion-${c.id}`} className="text-sm">
                          {c.title}
                        </label>
                        <span className="shrink-0 text-xs text-muted-foreground tabular">out of {c.maxPoints}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Input
                          id={`criterion-${c.id}`}
                          type="number"
                          min={0}
                          max={c.maxPoints}
                          inputMode="numeric"
                          value={points[c.id] ?? ''}
                          onChange={(e) => setPoints((p) => ({ ...p, [c.id]: e.target.value }))}
                          className="w-20 shrink-0 tabular"
                          
                        />
                        <Input
                          value={comments[c.id] ?? ''}
                          onChange={(e) => setComments((p) => ({ ...p, [c.id]: e.target.value }))}
                          placeholder="Note for this criterion (optional)"
                          aria-label={`Comment on ${c.title}`}
                        />
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-4 space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Entered this time</span>
                    <span className="tabular">
                      {formatNumber(rubricTotal)} / {formatNumber(rubricMax)}
                    </span>
                  </div>
                  <Meter value={rubricTotal} max={rubricMax || 100} label="Rubric points entered" />
                </div>
                <Button className="mt-4" onClick={() => void saveRubric()} disabled={busy !== null}>
                  {busy === 'rubric' && <Spinner />}
                  Save rubric score
                </Button>
              </Section>
            )}

            <Section
              title="Mark and feedback"
              description={
                assignment.marks != null
                  ? `Marked out of ${assignment.marks}. Saving marks this submission as reviewed.`
                  : 'Saving marks this submission as reviewed.'
              }
            >
              <div className="space-y-4">
                <Field>
                  <FieldLabel htmlFor="submission-marks">Marks</FieldLabel>
                  <Input
                    id="submission-marks"
                    type="number"
                    min={0}
                    max={assignment.marks ?? undefined}
                    inputMode="numeric"
                    value={marks}
                    onChange={(e) => setMarks(e.target.value)}
                    className="max-w-28 tabular"
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="submission-feedback">Feedback for the student</FieldLabel>
                  <Textarea
                    id="submission-feedback"
                    rows={3}
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    placeholder="What was good, and what to do differently next time."
                  />
                </Field>
              </div>
              <Button className="mt-4" onClick={() => void saveGrade()} disabled={busy !== null}>
                {busy === 'grade' && <Spinner />}
                Save grade
              </Button>
            </Section>

            <Section
              title="Plagiarism"
              description="Checks are recorded by hand; no similarity service is connected yet."
            >
              <div className="space-y-4">
                <Field>
                  <FieldLabel htmlFor="plagiarism-status">Result</FieldLabel>
                  <Select value={plagiarismStatus} onValueChange={setPlagiarismStatus}>
                    <SelectTrigger id="plagiarism-status" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PLAGIARISM_STATUSES.map((s) => (
                        <SelectItem key={s} value={s}>
                          {PLAGIARISM_LABELS[s]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field>
                  <FieldLabel htmlFor="plagiarism-score">Similarity (optional)</FieldLabel>
                  <Input
                    id="plagiarism-score"
                    type="number"
                    min={0}
                    max={100}
                    step="0.1"
                    inputMode="decimal"
                    value={plagiarismScore}
                    onChange={(e) => setPlagiarismScore(e.target.value)}
                    className="max-w-28 tabular"
                    placeholder="0–100"
                  />
                  <FieldDescription>
                    {submission.plagiarismCheckedAt
                      ? `Last recorded ${formatDateTime(submission.plagiarismCheckedAt)}.`
                      : 'Percentage of the work that matches another source.'}
                  </FieldDescription>
                </Field>
              </div>
              <Button className="mt-4" onClick={() => void savePlagiarism()} disabled={busy !== null}>
                {busy === 'plagiarism' && <Spinner />}
                Save check
              </Button>
            </Section>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
