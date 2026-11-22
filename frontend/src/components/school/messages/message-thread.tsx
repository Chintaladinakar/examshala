'use client';

import * as React from 'react';
import { ArrowLeft, MessageSquare, SendHorizontal } from 'lucide-react';
import { EmptyState, ErrorState } from '@/components/app/states';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { initialsFor, roleLabel } from '@/lib/client-auth';
import { formatDate, formatTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { ConversationSummary, Message } from './types';

function dayKey(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toDateString();
}

/** Right pane: the thread itself and the composer. */
export function MessageThread({
  conversation,
  messages,
  loading,
  error,
  sending,
  onSend,
  onRetry,
  onBack,
  className,
}: {
  conversation: ConversationSummary | null;
  messages: Message[];
  loading: boolean;
  error: unknown;
  sending: boolean;
  onSend: (body: string) => Promise<void>;
  onRetry: () => void;
  onBack: () => void;
  className?: string;
}) {
  const [draft, setDraft] = React.useState('');
  const scroller = React.useRef<HTMLDivElement>(null);
  const peerId = conversation?.otherUser?.id;

  // Keep the newest message in view as the thread loads and grows.
  React.useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, conversation?.conversationId]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = draft.trim();
    if (!body || sending) return;
    setDraft('');
    try {
      await onSend(body);
    } catch {
      // Put the text back so nothing the teacher typed is lost.
      setDraft(body);
    }
  }

  if (!conversation) {
    return (
      <div className={cn('min-h-0 overflow-hidden rounded-xl border bg-card', className)}>
        <EmptyState
          icon={MessageSquare}
          title="Pick a conversation"
          description="Choose someone on the left, or start a new conversation."
        />
      </div>
    );
  }

  return (
    <div className={cn('flex min-h-0 flex-col overflow-hidden rounded-xl border bg-card', className)}>
      <header className="flex shrink-0 items-center gap-3 border-b px-3 py-2.5">
        <Button type="button" variant="ghost" size="icon-sm" className="md:hidden" onClick={onBack} aria-label="Back to conversations">
          <ArrowLeft />
        </Button>
        <Avatar className="size-8 rounded-md">
          <AvatarFallback className="rounded-md text-[11px]">{initialsFor(conversation.otherUser?.name)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{conversation.otherUser?.name ?? 'Former member'}</p>
          <p className="truncate text-xs text-muted-foreground">{roleLabel(conversation.otherUser?.role)}</p>
        </div>
      </header>

      <div ref={scroller} className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 py-4">
        {error && !loading ? (
          <ErrorState error={error} onRetry={onRetry} compact />
        ) : loading && messages.length === 0 ? (
          <div className="space-y-3" aria-busy="true" aria-label="Loading messages">
            <Skeleton className="h-10 w-2/3 rounded-xl" />
            <Skeleton className="ml-auto h-10 w-1/2 rounded-xl" />
            <Skeleton className="h-16 w-3/4 rounded-xl" />
          </div>
        ) : messages.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No messages yet. Say hello.
          </p>
        ) : (
          <ul className="mt-auto space-y-3">
            {messages.map((m, i) => {
              // Conversations are one to one, so anyone who is not the other
              // participant is the signed-in user.
              const mine = Boolean(peerId) && m.Sender.id !== peerId;
              const showDay = i === 0 || dayKey(messages[i - 1]!.createdAt) !== dayKey(m.createdAt);
              return (
                <React.Fragment key={m.id}>
                  {showDay && (
                    <li className="flex items-center gap-3 py-1">
                      <span className="h-px flex-1 bg-border" />
                      <span className="text-xs text-muted-foreground">{formatDate(m.createdAt)}</span>
                      <span className="h-px flex-1 bg-border" />
                    </li>
                  )}
                  <li className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
                    <div className="max-w-[85%] sm:max-w-[75%]">
                      <div
                        className={cn(
                          'rounded-xl px-3 py-2 text-sm whitespace-pre-wrap',
                          mine ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground'
                        )}
                      >
                        {m.body}
                      </div>
                      <p
                        className={cn(
                          'mt-1 text-xs text-muted-foreground',
                          mine ? 'text-right' : 'text-left'
                        )}
                      >
                        {mine ? 'You' : m.Sender.name} · {formatTime(m.createdAt)}
                      </p>
                    </div>
                  </li>
                </React.Fragment>
              );
            })}
          </ul>
        )}
      </div>

      <form onSubmit={submit} className="flex shrink-0 items-end gap-2 border-t p-3">
        <Textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void submit(e);
            }
          }}
          placeholder="Write a message"
          aria-label="Message"
          rows={1}
          className="max-h-32 min-h-9 resize-none"
        />
        <Button type="submit" size="icon" aria-label="Send message" disabled={!draft.trim() || sending}>
          {sending ? <Spinner /> : <SendHorizontal />}
        </Button>
      </form>
    </div>
  );
}
