'use client';

import * as React from 'react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/app/status-badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { serverErrorMessage } from '@/lib/error-handler';
import { formatDate, pluralize } from '@/lib/format';

/** A row of GET /api/leave/all: a request with the person who filed it. */
export type LeaveReviewRow = {
  id: string;
  requesterRole: string;
  startDate: string;
  endDate: string;
  reason: string;
  status: string;
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  Requester: { id: string; name: string; email: string };
};

export type ReviewAction = 'approve' | 'reject';

/**
 * Inclusive length of a request, counted in whole calendar days.
 *
 * Both ends are compared at local midnight, because requests are stored with
 * whatever time of day they were filed for: the last day often lands at 23:59,
 * and subtracting the raw timestamps would count an extra day.
 */
export function leaveDays(request: { startDate: string; endDate: string }): number {
  const start = new Date(request.startDate);
  const end = new Date(request.endDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0;
  start.setHours(0, 0, 0, 0);
  end.setHours(0, 0, 0, 0);
  const days = Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
  return days > 0 ? days : 1;
}

export function leaveRange(request: { startDate: string; endDate: string }): string {
  const start = formatDate(request.startDate);
  const end = formatDate(request.endDate);
  return start === end ? start : `${start} – ${end}`;
}

/**
 * Approves or rejects one request, with a note the requester will read in the
 * notification and on their own leave screen.
 */
export function LeaveReviewDialog({
  request,
  action,
  onOpenChange,
  onReviewed,
}: {
  /** The request under review, or null when the dialog is closed. */
  request: LeaveReviewRow | null;
  action: ReviewAction;
  onOpenChange: (open: boolean) => void;
  onReviewed: (row: LeaveReviewRow) => void;
}) {
  const [note, setNote] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (request) setNote('');
  }, [request, action]);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!request) return;
    setSubmitting(true);
    try {
      const updated = await api.patch<{ status: string; reviewNote: string | null; reviewedAt: string | null }>(
        `/api/leave/${encodeURIComponent(request.id)}/review`,
        { action, reviewNote: note.trim() || undefined }
      );
      onReviewed({
        ...request,
        status: updated?.status ?? (action === 'approve' ? 'approved' : 'rejected'),
        reviewNote: updated?.reviewNote ?? (note.trim() || null),
        reviewedAt: updated?.reviewedAt ?? new Date().toISOString(),
      });
      toast.success(
        action === 'approve'
          ? `Leave approved for ${request.Requester.name}`
          : `Leave rejected for ${request.Requester.name}`
      );
      onOpenChange(false);
    } catch (err) {
      toast.error(serverErrorMessage(err, 'update'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={request !== null} onOpenChange={(next) => !submitting && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        {request && (
          <form onSubmit={onSubmit} className="space-y-5">
            <DialogHeader>
              <DialogTitle>{action === 'approve' ? 'Approve this leave?' : 'Reject this leave?'}</DialogTitle>
              <DialogDescription>
                {request.Requester.name} is notified either way, with your note if you write one.
              </DialogDescription>
            </DialogHeader>

            <dl className="divide-y rounded-lg border bg-muted/30 text-sm">
              <div className="flex items-center justify-between gap-4 px-3 py-2.5">
                <dt className="text-muted-foreground">Dates</dt>
                <dd className="text-right font-medium">
                  {leaveRange(request)}
                  <span className="ml-1.5 font-normal text-muted-foreground">
                    ({pluralize(leaveDays(request), 'day')})
                  </span>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 px-3 py-2.5">
                <dt className="text-muted-foreground">Requested by</dt>
                <dd className="flex items-center gap-2 text-right font-medium">
                  {request.Requester.name}
                  <StatusBadge tone="neutral" dot={false} status={request.requesterRole} />
                </dd>
              </div>
              <div className="px-3 py-2.5">
                <dt className="mb-1 text-muted-foreground">Reason</dt>
                <dd className="break-words">{request.reason}</dd>
              </div>
            </dl>

            <Field>
              <FieldLabel htmlFor="review-note">Note (optional)</FieldLabel>
              <Textarea
                id="review-note"
                rows={3}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder={
                  action === 'approve'
                    ? 'Anything to arrange before the days off, such as cover for the classes.'
                    : 'Why this cannot be granted, and what they could do instead.'
                }
              />
              <FieldDescription>They see this on their leave screen.</FieldDescription>
            </Field>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={submitting}>
                Cancel
              </Button>
              <Button type="submit" variant={action === 'reject' ? 'destructive' : 'default'} disabled={submitting}>
                {submitting && <Spinner />}
                {action === 'approve' ? 'Approve leave' : 'Reject leave'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
