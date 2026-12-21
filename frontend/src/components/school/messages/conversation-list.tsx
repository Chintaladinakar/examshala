'use client';

import * as React from 'react';
import { MessageSquarePlus } from 'lucide-react';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/app/states';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { initialsFor, roleLabel } from '@/lib/client-auth';
import { formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { ConversationSummary } from './types';

/** Left pane: every conversation, newest first, with unread state. */
export function ConversationList({
  conversations,
  activeId,
  loading,
  error,
  onSelect,
  onRetry,
  onStartNew,
  className,
}: {
  conversations: ConversationSummary[];
  activeId: string | null;
  loading: boolean;
  error: unknown;
  onSelect: (id: string) => void;
  onRetry: () => void;
  onStartNew: () => void;
  className?: string;
}) {
  return (
    <div className={cn('flex min-h-0 flex-col overflow-hidden rounded-xl border bg-card', className)}>
      {error && !loading ? (
        <ErrorState error={error} onRetry={onRetry} />
      ) : loading ? (
        <ListSkeleton rows={6} />
      ) : conversations.length === 0 ? (
        <EmptyState
          icon={MessageSquarePlus}
          title="No conversations yet"
          description="Message a student, a parent or the principal. Replies land here."
          action={
            <Button type="button" variant="outline" onClick={onStartNew}>
              Start a conversation
            </Button>
          }
        />
      ) : (
        <ul className="min-h-0 flex-1 divide-y overflow-y-auto">
          {conversations.map((c) => {
            const active = c.conversationId === activeId;
            const unread = c.unreadCount > 0;
            return (
              <li key={c.conversationId}>
                <button
                  type="button"
                  onClick={() => onSelect(c.conversationId)}
                  aria-current={active ? 'true' : undefined}
                  className={cn(
                    'flex w-full items-start gap-3 px-3 py-3 text-left outline-none transition-colors hover:bg-accent/50 focus-visible:bg-accent/50',
                    active && 'bg-accent'
                  )}
                >
                  <Avatar className="size-8 shrink-0 rounded-md">
                    <AvatarFallback className="rounded-md text-[11px]">
                      {initialsFor(c.otherUser?.name)}
                    </AvatarFallback>
                  </Avatar>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className={cn('truncate text-sm', unread ? 'font-semibold' : 'font-medium')}>
                        {c.otherUser?.name ?? 'Former member'}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground" suppressHydrationWarning>
                        {formatRelative(c.lastMessageAt)}
                      </span>
                    </span>
                    <span className="mt-0.5 flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          'truncate text-xs',
                          unread ? 'text-foreground' : 'text-muted-foreground'
                        )}
                      >
                        {c.lastMessage?.body ?? `${roleLabel(c.otherUser?.role)} · no messages yet`}
                      </span>
                      {unread && (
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
  );
}
