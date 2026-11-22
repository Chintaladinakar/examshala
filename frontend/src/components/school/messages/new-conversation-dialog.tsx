'use client';

import * as React from 'react';
import { toast } from 'sonner';
import { ErrorState, ListSkeleton } from '@/components/app/states';
import { SearchInput } from '@/components/app/toolbar';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import { api } from '@/lib/api';
import { initialsFor, roleLabel } from '@/lib/client-auth';
import { getUserFriendlyErrorMessage } from '@/lib/error-handler';
import type { Contact } from './types';

/**
 * Picks someone to message. Contacts come from
 * `GET /api/messages/contacts`, which lists only people the signed-in user has
 * a real relationship with in this workspace.
 */
export function NewConversationDialog({
  open,
  onOpenChange,
  onStarted,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onStarted: (conversationId: string) => void;
}) {
  const [contacts, setContacts] = React.useState<Contact[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);
  const [search, setSearch] = React.useState('');
  const [startingId, setStartingId] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<Contact[]>('/api/messages/contacts');
      setContacts(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (!open) return;
    setSearch('');
    void load();
  }, [open, load]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter((c) => `${c.name} ${c.email} ${c.role}`.toLowerCase().includes(q));
  }, [contacts, search]);

  async function start(contact: Contact) {
    setStartingId(contact.id);
    try {
      const res = await api.post<{ conversationId: string }>('/api/messages/conversations', {
        recipientUserId: contact.id,
      });
      if (!res?.conversationId) throw new Error('No conversation returned');
      onStarted(res.conversationId);
      onOpenChange(false);
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: 'create' }));
    } finally {
      setStartingId(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !startingId && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New message</DialogTitle>
          <DialogDescription>
            You can message the students you teach, their parents and the principal.
          </DialogDescription>
        </DialogHeader>

        <SearchInput value={search} onChange={setSearch} placeholder="Search by name or email" className="sm:w-full" />

        <div className="-mx-4 max-h-[50dvh] min-h-40 overflow-y-auto border-y">
          {error && !loading ? (
            <ErrorState error={error} onRetry={() => void load()} compact className="m-3" />
          ) : loading ? (
            <ListSkeleton rows={4} />
          ) : filtered.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">
              {contacts.length === 0
                ? 'No one to message yet. Contacts appear once you are assigned to a class.'
                : 'No contact matches that search.'}
            </p>
          ) : (
            <ul className="divide-y">
              {filtered.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => void start(c)}
                    disabled={startingId !== null}
                    className="flex w-full items-center gap-3 px-4 py-2.5 text-left outline-none transition-colors hover:bg-accent/50 focus-visible:bg-accent/50 disabled:opacity-60"
                  >
                    <Avatar className="size-7 rounded-md">
                      <AvatarFallback className="rounded-md text-[11px]">{initialsFor(c.name)}</AvatarFallback>
                    </Avatar>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{c.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {roleLabel(c.role)} · {c.email}
                      </span>
                    </span>
                    {startingId === c.id && <Spinner />}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
