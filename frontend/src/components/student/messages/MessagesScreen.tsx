'use client';

import * as React from 'react';
import { ArrowLeft, MessageSquare, Plus, RotateCw, SendHorizonal } from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/app/states';
import { PageHeader } from '@/components/app/page-header';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { initialsFor } from '@/lib/client-auth';
import { getUserFriendlyErrorMessage, logDeveloperError } from '@/lib/error-handler';
import { formatDate, formatRelative, formatTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { NewConversationDialog } from '@/components/student/messages/NewConversationDialog';
import { roleLabel, type ChatMessage, type Conversation } from '@/components/student/messages/types';

const POLL_MS = 20_000;

export function MessagesScreen() {
  const [conversations, setConversations] = React.useState<Conversation[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [listError, setListError] = React.useState<unknown>(null);
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [newOpen, setNewOpen] = React.useState(false);

  const loadConversations = React.useCallback(async (): Promise<Conversation[]> => {
    const data = await api.get<Conversation[]>('/api/messages/conversations');
    const list = Array.isArray(data) ? data : [];
    setConversations(list);
    return list;
  }, []);

  const reload = React.useCallback(async () => {
    setLoading(true);
    setListError(null);
    try {
      await loadConversations();
    } catch (err) {
      logDeveloperError(err, { action: 'load', feature: 'student_conversations' });
      setListError(err);
    } finally {
      setLoading(false);
    }
  }, [loadConversations]);

  React.useEffect(() => {
    void reload();
  }, [reload]);

  // Keep the list fresh while the tab is open; the API has no push channel.
  React.useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void loadConversations().catch(() => {});
    }, POLL_MS);
    return () => window.clearInterval(id);
  }, [loadConversations]);

  const active = conversations.find((c) => c.conversationId === activeId) ?? null;

  function openConversation(id: string) {
    setActiveId(id);
    setConversations((prev) =>
      prev.map((c) => (c.conversationId === id ? { ...c, unreadCount: 0 } : c))
    );
  }

  const totalUnread = conversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0);

  return (
    <>
      <PageHeader
        title="Messages"
        description={
          totalUnread > 0
            ? `${totalUnread} unread ${totalUnread === 1 ? 'message' : 'messages'} from your teachers.`
            : 'Talk to the teachers of your classes.'
        }
        actions={
          <Button onClick={() => setNewOpen(true)}>
            <Plus />
            New message
          </Button>
        }
      />

      <div className="grid gap-4 md:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        {/* Conversation list */}
        <div
          className={cn(
            'overflow-hidden rounded-xl border bg-card md:flex md:h-[calc(100dvh-15rem)] md:flex-col',
            activeId && 'hidden md:flex'
          )}
        >
          <div className="flex items-center justify-between gap-2 border-b px-4 py-2.5">
            <h2 className="text-sm font-medium">Conversations</h2>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Refresh conversations"
              onClick={() => void reload()}
              disabled={loading}
            >
              <RotateCw className={loading ? 'animate-spin' : undefined} />
            </Button>
          </div>

          <div className="md:min-h-0 md:flex-1 md:overflow-y-auto">
            {loading ? (
              <ListSkeleton rows={4} />
            ) : listError ? (
              <ErrorState error={listError} onRetry={() => void reload()} />
            ) : conversations.length === 0 ? (
              <EmptyState
                icon={MessageSquare}
                title="No conversations yet"
                description="Message a teacher about homework, an exam or an absence. They see it in their own inbox."
                action={
                  <Button variant="outline" onClick={() => setNewOpen(true)}>
                    <Plus />
                    New message
                  </Button>
                }
              />
            ) : (
              <ul className="divide-y">
                {conversations.map((c) => {
                  const selected = c.conversationId === activeId;
                  return (
                    <li key={c.conversationId}>
                      <button
                        type="button"
                        onClick={() => openConversation(c.conversationId)}
                        aria-current={selected ? 'true' : undefined}
                        className={cn(
                          'flex w-full items-start gap-3 px-4 py-3 text-left outline-none transition-colors hover:bg-accent/50 focus-visible:bg-accent/50',
                          selected && 'bg-accent/60'
                        )}
                      >
                        <Avatar className="size-8 rounded-md">
                          <AvatarFallback className="rounded-md text-[11px]">
                            {initialsFor(c.otherUser?.name)}
                          </AvatarFallback>
                        </Avatar>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline justify-between gap-2">
                            <span className="min-w-0 truncate text-sm font-medium">
                              {c.otherUser?.name ?? 'Unknown person'}
                            </span>
                            {c.lastMessageAt && (
                              // `formatRelative` is computed against the clock, so when a
                              // message's age crosses a boundary between the server render
                              // and hydration ("19 hours ago" becoming "20 hours ago") the
                              // two strings differ and React reports a mismatch. The value
                              // is correct in both; only the instant it was read differs.
                              <span className="shrink-0 text-xs text-muted-foreground" suppressHydrationWarning>
                                {formatRelative(c.lastMessageAt)}
                              </span>
                            )}
                          </span>
                          <span className="mt-0.5 flex items-center gap-2">
                            <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                              {c.lastMessage?.body ?? roleLabel(c.otherUser?.role) ?? 'No messages yet'}
                            </span>
                            {c.unreadCount > 0 && (
                              <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-medium text-primary-foreground tabular">
                                {c.unreadCount}
                              </span>
                            )}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Thread */}
        <div className={cn('min-w-0', !activeId && 'hidden md:block')}>
          {active ? (
            <Thread
              key={active.conversationId}
              conversation={active}
              onBack={() => setActiveId(null)}
              onSent={() => void loadConversations().catch(() => {})}
            />
          ) : (
            <div className="hidden h-[calc(100dvh-15rem)] items-center justify-center rounded-xl border bg-card md:flex">
              <EmptyState
                icon={MessageSquare}
                title="Choose a conversation"
                description="Pick someone on the left, or start a new message."
              />
            </div>
          )}
        </div>
      </div>

      <NewConversationDialog
        open={newOpen}
        onOpenChange={setNewOpen}
        onStarted={async (conversationId) => {
          try {
            await loadConversations();
          } catch {
            // The thread still opens; the list refreshes on the next poll.
          }
          openConversation(conversationId);
        }}
      />
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Thread                                                                      */
/* -------------------------------------------------------------------------- */

function Thread({
  conversation,
  onBack,
  onSent,
}: {
  conversation: Conversation;
  onBack: () => void;
  onSent: () => void;
}) {
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);
  const [draft, setDraft] = React.useState('');
  const [sending, setSending] = React.useState(false);
  const scrollRef = React.useRef<HTMLDivElement>(null);

  const otherId = conversation.otherUser?.id;
  const path = `/api/messages/conversations/${encodeURIComponent(conversation.conversationId)}`;

  const load = React.useCallback(
    async (quiet = false) => {
      if (!quiet) {
        setLoading(true);
        setError(null);
      }
      try {
        const data = await api.get<ChatMessage[]>(path);
        setMessages(Array.isArray(data) ? data : []);
      } catch (err) {
        logDeveloperError(err, { action: 'load', feature: 'student_thread' });
        if (!quiet) setError(err);
      } finally {
        if (!quiet) setLoading(false);
      }
    },
    [path]
  );

  React.useEffect(() => {
    void load();
  }, [load]);

  React.useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void load(true);
    }, POLL_MS);
    return () => window.clearInterval(id);
  }, [load]);

  React.useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  async function send() {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    const optimistic: ChatMessage = {
      id: `pending-${Date.now()}`,
      conversationId: conversation.conversationId,
      senderId: otherId ? `not-${otherId}` : 'me',
      body,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimistic]);
    setDraft('');
    try {
      const saved = await api.post<ChatMessage>(path, { body });
      setMessages((prev) => prev.map((m) => (m.id === optimistic.id ? saved : m)));
      onSent();
    } catch (err) {
      logDeveloperError(err, { action: 'create', feature: 'student_send_message' });
      setMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
      setDraft(body);
      toast.error(getUserFriendlyErrorMessage(err, { action: 'create' }));
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex h-[calc(100dvh-16rem)] min-h-80 flex-col overflow-hidden rounded-xl border bg-card md:h-[calc(100dvh-15rem)]">
      <div className="flex items-center gap-2 border-b px-3 py-2.5 md:px-4">
        <Button variant="ghost" size="icon-sm" className="md:hidden" aria-label="Back to conversations" onClick={onBack}>
          <ArrowLeft />
        </Button>
        <Avatar className="size-8 rounded-md">
          <AvatarFallback className="rounded-md text-[11px]">{initialsFor(conversation.otherUser?.name)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{conversation.otherUser?.name ?? 'Unknown person'}</p>
          <p className="truncate text-xs text-muted-foreground">{roleLabel(conversation.otherUser?.role)}</p>
        </div>
      </div>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-3 py-4 md:px-4">
        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-12 w-3/5 rounded-lg" />
            <Skeleton className="ml-auto h-12 w-2/5 rounded-lg" />
            <Skeleton className="h-12 w-1/2 rounded-lg" />
          </div>
        ) : error ? (
          <ErrorState error={error} onRetry={() => void load()} />
        ) : messages.length === 0 ? (
          <EmptyState
            icon={MessageSquare}
            title="No messages yet"
            description={`Say hello to ${conversation.otherUser?.name ?? 'your teacher'} — they’ll see it in their inbox.`}
          />
        ) : (
          <ul className="space-y-3">
            {messages.map((m, i) => {
              const mine = otherId ? m.senderId !== otherId : false;
              const previous = messages[i - 1];
              const showDay =
                !previous || new Date(previous.createdAt).toDateString() !== new Date(m.createdAt).toDateString();
              return (
                <React.Fragment key={m.id}>
                  {showDay && (
                    <li className="flex justify-center py-1">
                      <span className="text-xs text-muted-foreground">{formatDate(m.createdAt)}</span>
                    </li>
                  )}
                  <li className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
                    <div
                      className={cn(
                        'max-w-[85%] rounded-lg border px-3 py-2 text-sm sm:max-w-[70%]',
                        mine ? 'bg-muted' : 'bg-background'
                      )}
                    >
                      <p className="whitespace-pre-wrap break-words">{m.body}</p>
                      <p className="mt-1 text-right text-[11px] text-muted-foreground">
                        {m.id.startsWith('pending-') ? 'Sending…' : formatTime(m.createdAt)}
                      </p>
                    </div>
                  </li>
                </React.Fragment>
              );
            })}
          </ul>
        )}
      </div>

      <form
        className="flex items-end gap-2 border-t p-2 md:p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <Textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void send();
            }
          }}
          rows={1}
          placeholder="Write a message"
          aria-label="Message"
          className="max-h-32 min-h-11 resize-none"
        />
        <Button type="submit" size="icon" className="size-11 shrink-0" disabled={!draft.trim() || sending} aria-label="Send message">
          {sending ? <Spinner /> : <SendHorizonal />}
        </Button>
      </form>
    </div>
  );
}
