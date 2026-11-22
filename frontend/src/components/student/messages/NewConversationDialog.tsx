'use client';

import * as React from 'react';
import { toast } from 'sonner';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/app/states';
import { SearchInput } from '@/components/app/toolbar';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import { api } from '@/lib/api';
import { initialsFor } from '@/lib/client-auth';
import { getUserFriendlyErrorMessage, logDeveloperError } from '@/lib/error-handler';
import { Users } from 'lucide-react';
import { roleLabel, type Contact } from '@/components/student/messages/types';

/**
 * Students may only message the teachers of the classes they are in, so the
 * contact list is exactly what the backend allows.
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
      logDeveloperError(err, { action: 'load', feature: 'student_message_contacts' });
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (open) void load();
  }, [open, load]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter((c) => `${c.name} ${c.email}`.toLowerCase().includes(q));
  }, [contacts, search]);

  async function start(contact: Contact) {
    setStartingId(contact.id);
    try {
      const data = await api.post<{ conversationId: string }>('/api/messages/conversations', {
        recipientUserId: contact.id,
      });
      if (!data?.conversationId) throw new Error('No conversation returned');
      onStarted(data.conversationId);
      onOpenChange(false);
    } catch (err) {
      logDeveloperError(err, { action: 'create', feature: 'student_start_conversation' });
      toast.error(getUserFriendlyErrorMessage(err, { action: 'create' }));
    } finally {
      setStartingId(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New message</DialogTitle>
          <DialogDescription>Pick a teacher from your classes.</DialogDescription>
        </DialogHeader>

        {contacts.length > 5 && (
          <SearchInput value={search} onChange={setSearch} placeholder="Search people" className="w-full sm:w-full" />
        )}

        <div className="-mx-6 max-h-80 overflow-y-auto border-y">
          {loading ? (
            <ListSkeleton rows={4} />
          ) : error ? (
            <ErrorState error={error} onRetry={() => void load()} />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={Users}
              title={contacts.length === 0 ? 'No one to message yet' : 'No one matches'}
              description={
                contacts.length === 0
                  ? 'You can message the teachers of the classes you’re in. Ask your school to add you to a class.'
                  : 'Try a different name.'
              }
            />
          ) : (
            <ul className="divide-y">
              {filtered.map((contact) => (
                <li key={contact.id}>
                  <button
                    type="button"
                    onClick={() => void start(contact)}
                    disabled={startingId !== null}
                    className="flex w-full items-center gap-3 px-6 py-3 text-left outline-none transition-colors hover:bg-accent/50 focus-visible:bg-accent/50 disabled:opacity-60"
                  >
                    <Avatar className="size-8 rounded-md">
                      <AvatarFallback className="rounded-md text-[11px]">{initialsFor(contact.name)}</AvatarFallback>
                    </Avatar>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{contact.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {[roleLabel(contact.role), contact.email].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    {startingId === contact.id && <Spinner />}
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
