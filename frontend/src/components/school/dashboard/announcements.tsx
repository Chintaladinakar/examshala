'use client';

import * as React from 'react';
import Link from 'next/link';
import { Megaphone, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Panel } from '@/components/app/panel';
import { EmptyState } from '@/components/app/states';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { getUserFriendlyErrorMessage } from '@/lib/error-handler';
import { formatRelative } from '@/lib/format';
import type { DashboardAnnouncement } from './types';

/**
 * The workspace bulletin. Principals can publish from here; everyone else
 * reads. Publishing posts to `/api/tutor/announcements`, which proxies
 * `POST /api/school/announcements`.
 */
export function AnnouncementsPanel({
  announcements,
  canPublish,
  allHref,
  onPublished,
}: {
  announcements: DashboardAnnouncement[];
  canPublish: boolean;
  allHref?: string;
  onPublished: () => void | Promise<void>;
}) {
  const [open, setOpen] = React.useState(false);

  return (
    <Panel
      title="Announcements"
      description="The five most recent posts"
      action={
        <>
          {allHref && (
            <Button asChild variant="ghost" size="sm">
              <Link href={allHref}>All</Link>
            </Button>
          )}
          {canPublish && (
            <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
              <Plus />
              Post
            </Button>
          )}
        </>
      }
      flush
    >
      {announcements.length === 0 ? (
        <EmptyState
          icon={Megaphone}
          title="No announcements yet"
          description={
            canPublish
              ? 'Post one to reach every teacher and student in this workspace.'
              : 'Posts from your principal appear here.'
          }
          action={
            canPublish ? (
              <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
                <Plus />
                Post an announcement
              </Button>
            ) : undefined
          }
        />
      ) : (
        <ul className="divide-y">
          {announcements.map((a) => (
            <li key={a.id} className="px-4 py-3.5 md:px-5">
              <p className="text-sm font-medium">{a.title}</p>
              <p className="mt-1 line-clamp-3 text-sm text-muted-foreground">{a.message}</p>
              <p className="mt-1.5 text-xs text-muted-foreground" suppressHydrationWarning>
                {a.actionUrl ? `${a.actionUrl} · ` : ''}
                {formatRelative(a.createdAt)}
              </p>
            </li>
          ))}
        </ul>
      )}

      {canPublish && <PublishAnnouncementDialog open={open} onOpenChange={setOpen} onPublished={onPublished} />}
    </Panel>
  );
}

function PublishAnnouncementDialog({
  open,
  onOpenChange,
  onPublished,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPublished: () => void | Promise<void>;
}) {
  const [title, setTitle] = React.useState('');
  const [message, setMessage] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);

  function close(next: boolean) {
    if (submitting) return;
    onOpenChange(next);
    if (!next) {
      window.setTimeout(() => {
        setTitle('');
        setMessage('');
      }, 200);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/api/tutor/announcements', { title: title.trim(), message: message.trim() });
      toast.success('Announcement posted');
      await onPublished();
      close(false);
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: 'create' }));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={onSubmit} className="space-y-5">
          <DialogHeader>
            <DialogTitle>Post an announcement</DialogTitle>
            <DialogDescription>Everyone in this workspace sees it on their dashboard.</DialogDescription>
          </DialogHeader>

          <FieldGroup className="gap-4">
            <Field>
              <FieldLabel htmlFor="announcement-title">Title</FieldLabel>
              <Input
                id="announcement-title"
                required
                autoFocus
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Half-yearly exams start on Monday"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="announcement-message">Message</FieldLabel>
              <Textarea
                id="announcement-message"
                required
                rows={5}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="What people need to know, and what they should do."
              />
              <FieldDescription>Announcements cannot be edited after posting.</FieldDescription>
            </Field>
          </FieldGroup>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => close(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting || !title.trim() || !message.trim()}>
              {submitting && <Spinner />}
              Post announcement
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
