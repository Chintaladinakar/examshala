'use client';

import * as React from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { getUserFriendlyErrorMessage } from '@/lib/error-handler';

export type LeaveRequest = {
  id: string;
  startDate: string;
  endDate: string;
  reason: string;
  status: string;
  reviewNote: string | null;
  reviewedAt?: string | null;
  createdAt: string;
};

function today(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

/** Files a leave request for the signed-in teacher. The principal reviews it. */
export function LeaveRequestDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (created: LeaveRequest) => void;
}) {
  const [startDate, setStartDate] = React.useState('');
  const [endDate, setEndDate] = React.useState('');
  const [reason, setReason] = React.useState('');
  const [rangeError, setRangeError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    const start = today();
    setStartDate(start);
    setEndDate(start);
    setReason('');
    setRangeError(null);
  }, [open]);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (endDate < startDate) {
      setRangeError('The last day cannot be before the first day.');
      return;
    }
    setRangeError(null);
    setSubmitting(true);
    try {
      const created = await api.post<LeaveRequest>('/api/leave', {
        startDate,
        endDate,
        reason: reason.trim(),
      });
      toast.success('Leave request sent to the principal');
      onCreated(created);
      onOpenChange(false);
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: 'create' }));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !submitting && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={onSubmit} className="space-y-5">
          <DialogHeader>
            <DialogTitle>Request leave</DialogTitle>
            <DialogDescription>
              The principal is notified and can approve or reject it. You can see the decision here.
            </DialogDescription>
          </DialogHeader>

          <FieldGroup className="gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={rangeError ? true : undefined}>
                <FieldLabel htmlFor="leave-start">First day</FieldLabel>
                <Input
                  id="leave-start"
                  type="date"
                  required
                  value={startDate}
                  onChange={(event) => {
                    setStartDate(event.target.value);
                    if (endDate && event.target.value > endDate) setEndDate(event.target.value);
                  }}
                />
              </Field>
              <Field data-invalid={rangeError ? true : undefined}>
                <FieldLabel htmlFor="leave-end">Last day</FieldLabel>
                <Input
                  id="leave-end"
                  type="date"
                  required
                  min={startDate || undefined}
                  value={endDate}
                  onChange={(event) => setEndDate(event.target.value)}
                />
                <FieldDescription>Same as the first day for one day off.</FieldDescription>
              </Field>
            </div>
            {rangeError && <FieldError errors={[{ message: rangeError }]} />}

            <Field>
              <FieldLabel htmlFor="leave-reason">Reason</FieldLabel>
              <Textarea
                id="leave-reason"
                required
                rows={3}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Why you need these days off, and anything the principal should arrange."
              />
            </Field>
          </FieldGroup>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Spinner />}
              Send request
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
