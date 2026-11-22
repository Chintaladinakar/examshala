'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';

export type ReviewAction = 'approve' | 'reject';

/**
 * Principal approval for an exam or a bank question. A rejection carries an
 * optional note, which the API sends to the author as a notification.
 */
export function ReviewDialog({
  open,
  onOpenChange,
  action,
  subject,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  action: ReviewAction;
  /** What is being reviewed, e.g. the exam title. */
  subject: string;
  onSubmit: (note: string | undefined) => Promise<void>;
}) {
  const [note, setNote] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (open) setNote('');
  }, [open]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await onSubmit(note.trim() || undefined);
      onOpenChange(false);
    } catch {
      // The caller shows the error; keep the dialog open to retry.
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="space-y-5">
          <DialogHeader>
            <DialogTitle>{action === 'approve' ? 'Approve this?' : 'Send back for changes?'}</DialogTitle>
            <DialogDescription>
              {action === 'approve'
                ? `“${subject}” becomes available to publish, and the author is notified.`
                : `The author of “${subject}” is notified and can edit and resubmit.`}
            </DialogDescription>
          </DialogHeader>

          {action === 'reject' && (
            <Field>
              <FieldLabel htmlFor="review-note">Note for the author (optional)</FieldLabel>
              <Textarea
                id="review-note"
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Two options are nearly identical — please rewrite them."
              />
              <FieldDescription>Included in the notification they receive.</FieldDescription>
            </Field>
          )}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" variant={action === 'reject' ? 'destructive' : 'default'} disabled={busy}>
              {busy && <Spinner />}
              {action === 'approve' ? 'Approve' : 'Send back'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
