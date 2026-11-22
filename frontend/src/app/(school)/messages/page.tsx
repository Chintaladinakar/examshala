'use client';

import * as React from 'react';
import { Plus, RotateCw } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/app/page-header';
import { ConversationList } from '@/components/school/messages/conversation-list';
import { MessageThread } from '@/components/school/messages/message-thread';
import { NewConversationDialog } from '@/components/school/messages/new-conversation-dialog';
import type { ConversationSummary, Message } from '@/components/school/messages/types';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { getUserFriendlyErrorMessage } from '@/lib/error-handler';
import { pluralize } from '@/lib/format';
import { cn } from '@/lib/utils';

/** No realtime transport exists, so the screen polls while the tab is visible. */
const CONVERSATIONS_POLL_MS = 20_000;
const THREAD_POLL_MS = 10_000;

export default function MessagesPage() {
  const [conversations, setConversations] = React.useState<ConversationSummary[]>([]);
  const [loadingList, setLoadingList] = React.useState(true);
  const [listError, setListError] = React.useState<unknown>(null);

  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [messages, setMessages] = React.useState<Message[]>([]);
  const [loadingThread, setLoadingThread] = React.useState(false);
  const [threadError, setThreadError] = React.useState<unknown>(null);
  const [sending, setSending] = React.useState(false);
  const [newOpen, setNewOpen] = React.useState(false);

  const loadConversations = React.useCallback(async (quiet = false) => {
    if (!quiet) setLoadingList(true);
    try {
      const data = await api.get<ConversationSummary[]>('/api/messages/conversations');
      setConversations(Array.isArray(data) ? data : []);
      setListError(null);
    } catch (err) {
      if (!quiet) setListError(err);
    } finally {
      if (!quiet) setLoadingList(false);
    }
  }, []);

  const loadThread = React.useCallback(async (id: string, quiet = false) => {
    if (!quiet) setLoadingThread(true);
    try {
      const data = await api.get<Message[]>(`/api/messages/conversations/${id}`);
      setMessages(Array.isArray(data) ? data : []);
      setThreadError(null);
      // Reading the thread clears unread server side; mirror that here.
      setConversations((prev) =>
        prev.map((c) => (c.conversationId === id ? { ...c, unreadCount: 0 } : c))
      );
    } catch (err) {
      if (!quiet) setThreadError(err);
    } finally {
      if (!quiet) setLoadingThread(false);
    }
  }, []);

  React.useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  React.useEffect(() => {
    if (!activeId) {
      setMessages([]);
      return;
    }
    void loadThread(activeId);
  }, [activeId, loadThread]);

  // Poll quietly: a background refresh must never flash a skeleton or an error
  // over a thread the user is reading.
  React.useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void loadConversations(true);
      if (activeId) void loadThread(activeId, true);
    }, CONVERSATIONS_POLL_MS);
    return () => window.clearInterval(timer);
  }, [activeId, loadConversations, loadThread]);

  React.useEffect(() => {
    if (!activeId) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void loadThread(activeId, true);
    }, THREAD_POLL_MS);
    return () => window.clearInterval(timer);
  }, [activeId, loadThread]);

  const active = conversations.find((c) => c.conversationId === activeId) ?? null;
  const unreadTotal = conversations.reduce((sum, c) => sum + c.unreadCount, 0);

  async function send(body: string) {
    if (!activeId) return;
    setSending(true);
    try {
      const created = await api.post<Message>(`/api/messages/conversations/${activeId}`, { body });
      setMessages((prev) => (created?.id ? [...prev, created] : prev));
      setConversations((prev) =>
        prev
          .map((c) =>
            c.conversationId === activeId
              ? {
                  ...c,
                  lastMessage: created?.id
                    ? { id: created.id, body: created.body, createdAt: created.createdAt, senderId: created.Sender.id }
                    : c.lastMessage,
                  lastMessageAt: created?.createdAt ?? c.lastMessageAt,
                  unreadCount: 0,
                }
              : c
          )
          .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime())
      );
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: 'submit' }));
      throw err;
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Messages"
        description={
          loadingList
            ? 'Conversations with students, parents and the principal.'
            : conversations.length === 0
              ? 'Conversations with students, parents and the principal.'
              : `${pluralize(conversations.length, 'conversation')}${unreadTotal > 0 ? `, ${unreadTotal} unread` : ''}.`
        }
        actions={
          <>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Refresh"
              onClick={() => {
                void loadConversations();
                if (activeId) void loadThread(activeId);
              }}
            >
              <RotateCw className={loadingList ? 'animate-spin' : undefined} />
            </Button>
            <Button type="button" onClick={() => setNewOpen(true)}>
              <Plus />
              New message
            </Button>
          </>
        }
      />

      <div className="grid h-[calc(100dvh-13rem)] min-h-[26rem] grid-cols-1 gap-4 md:grid-cols-[19rem_1fr]">
        <ConversationList
          conversations={conversations}
          activeId={activeId}
          loading={loadingList}
          error={listError}
          onSelect={setActiveId}
          onRetry={() => void loadConversations()}
          onStartNew={() => setNewOpen(true)}
          className={cn(activeId ? 'hidden md:flex' : 'flex')}
        />
        <MessageThread
          conversation={active}
          messages={messages}
          loading={loadingThread}
          error={threadError}
          sending={sending}
          onSend={send}
          onRetry={() => activeId && void loadThread(activeId)}
          onBack={() => setActiveId(null)}
          className={cn(activeId ? 'flex' : 'hidden md:flex')}
        />
      </div>

      <NewConversationDialog
        open={newOpen}
        onOpenChange={setNewOpen}
        onStarted={(id) => {
          setActiveId(id);
          void loadConversations(true);
        }}
      />
    </>
  );
}
