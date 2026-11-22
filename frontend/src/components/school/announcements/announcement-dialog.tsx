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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { serverErrorMessage } from '@/lib/error-handler';
import { pluralize } from '@/lib/format';

/**
 * An announcement is a `Notification` row with `type = 'announcement'`:
 * a title, a message, the author's name and the date it went out. `archived`
 * keeps it out of the active list.
 */
export type Announcement = {
  id: string;
  title: string;
  message: string;
  author: string | null;
  createdAt: string;
  archived: boolean;
};

export type Audience = 'all' | 'teachers' | 'students';

const AUDIENCES: { value: Audience; label: string }[] = [
  { value: 'all', label: 'Everyone' },
  { value: 'teachers', label: 'Teachers' },
  { value: 'students', label: 'Students' },
];

const TITLE_MAX = 120;

/**
 * Writes a new announcement or edits an existing one.
 *
 * The audience chooses who is notified when it is published; the table has no
 * column for it, so it is not offered when editing.
 */
export function AnnouncementDialog({
  open,
  onOpenChange,
  announcement,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Null composes a new announcement. */
  announcement: Announcement | null;
  onSaved: (saved: Announcement, mode: 'create' | 'update') => void;
}) {
  const editing = announcement !== null;
  const [title, setTitle] = React.useState('');
  const [message, setMessage] = React.useState('');
  const [audience, setAudience] = React.useState<Audience>('all');
  const [invalid, setInvalid] = React.useState<{ title?: string; message?: string }>({});
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setTitle(announcement?.title ?? '');
    setMessage(announcement?.message ?? '');
    setAudience('all');
    setInvalid({});
  }, [open, announcement]);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const nextTitle = title.trim();
    const nextMessage = message.trim();
    const problems: { title?: string; message?: string } = {};
    if (!nextTitle) problems.title = 'Give the announcement a title.';
    if (!nextMessage) problems.message = 'Write the message people will read.';
    setInvalid(problems);
    if (problems.title || problems.message) return;

    setSubmitting(true);
    try {
      if (editing && announcement) {
        const saved = await api.patch<Announcement>('/api/principal/announcements', {
          id: announcement.id,
          action: 'edit',
          title: nextTitle,
          message: nextMessage,
        });
        onSaved({ ...announcement, ...saved }, 'update');
        toast.success('Announcement updated');
      } else {
        const saved = await api.post<Announcement & { notified?: number }>('/api/principal/announcements', {
          title: nextTitle,
          message: nextMessage,
          audience,
        });
        onSaved(saved, 'create');
        toast.success(
          saved.notified && saved.notified > 0
            ? `Published and notified ${pluralize(saved.notified, 'person', 'people')}`
            : 'Announcement published'
        );
      }
      onOpenChange(false);
    } catch (err) {
      toast.error(serverErrorMessage(err, editing ? 'update' : 'create'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !submitting && onOpenChange(next)}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={onSubmit} className="space-y-5">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit announcement' : 'New announcement'}</DialogTitle>
            <DialogDescription>
              {editing
                ? 'The wording changes everywhere it appears. Nobody is notified again.'
                : 'It appears in the workspace announcements straight away.'}
            </DialogDescription>
          </DialogHeader>

          <FieldGroup className="gap-4">
            <Field data-invalid={invalid.title ? true : undefined}>
              <FieldLabel htmlFor="announcement-title">Title</FieldLabel>
              <Input
                id="announcement-title"
                value={title}
                maxLength={TITLE_MAX}
                autoFocus
                aria-invalid={invalid.title ? true : undefined}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (invalid.title) setInvalid((prev) => ({ ...prev, title: undefined }));
                }}
                placeholder="Library timings revised for examination month"
              />
              {invalid.title ? <FieldError>{invalid.title}</FieldError> : null}
            </Field>

            <Field data-invalid={invalid.message ? true : undefined}>
              <FieldLabel htmlFor="announcement-message">Message</FieldLabel>
              <Textarea
                id="announcement-message"
                rows={5}
                value={message}
                aria-invalid={invalid.message ? true : undefined}
                onChange={(e) => {
                  setMessage(e.target.value);
                  if (invalid.message) setInvalid((prev) => ({ ...prev, message: undefined }));
                }}
                placeholder="The library will stay open until 18:00 on all working days during the examination month."
              />
              {invalid.message ? <FieldError>{invalid.message}</FieldError> : null}
            </Field>

            {!editing && (
              <Field>
                <FieldLabel htmlFor="announcement-audience">Notify</FieldLabel>
                <Select value={audience} onValueChange={(v) => setAudience(v as Audience)}>
                  <SelectTrigger id="announcement-audience" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {AUDIENCES.map((a) => (
                      <SelectItem key={a.value} value={a.value}>
                        {a.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldDescription>
                  Who gets a notification now. Everyone in the workspace can still read it in their announcements.
                </FieldDescription>
              </Field>
            )}
          </FieldGroup>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Spinner />}
              {editing ? 'Save changes' : 'Publish'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
