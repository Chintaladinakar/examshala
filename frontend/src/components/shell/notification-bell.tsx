'use client';

import * as React from 'react';
import Link from 'next/link';
import { Bell, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

type Notification = {
  id: string;
  type?: string;
  title: string;
  message: string;
  isRead: boolean;
  actionUrl?: string | null;
  createdAt: string;
};

async function apiJson<T>(input: string, init?: RequestInit): Promise<T> {
  const res = await fetch(input, init);
  const body = (await res.json().catch(() => null)) as { success?: boolean; data?: T; error?: { message?: string }; message?: string } | null;
  if (!res.ok || !body?.success) throw new Error(body?.error?.message || body?.message || 'Request failed');
  return body.data as T;
}

export function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

/**
 * Notification bell shared by every shell.
 * Polls the unread count every 30s and loads the list when opened.
 */
export function NotificationBell({ className }: { className?: string }) {
  const [open, setOpen] = React.useState(false);
  const [items, setItems] = React.useState<Notification[] | null>(null);
  const [unread, setUnread] = React.useState(0);
  const [loading, setLoading] = React.useState(false);

  const loadUnread = React.useCallback(async () => {
    try {
      const data = await apiJson<{ unreadCount: number }>('/api/notifications/unread-count');
      setUnread(data.unreadCount ?? 0);
    } catch {
      // The bell is a convenience indicator; stay quiet on failure.
    }
  }, []);

  React.useEffect(() => {
    loadUnread();
    const id = window.setInterval(loadUnread, 30_000);
    return () => window.clearInterval(id);
  }, [loadUnread]);

  async function onOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setLoading(true);
      try {
        const data = await apiJson<Notification[]>('/api/notifications');
        setItems(Array.isArray(data) ? data : []);
      } catch {
        setItems([]);
      } finally {
        setLoading(false);
      }
    }
  }

  async function markRead(id: string) {
    try {
      await apiJson(`/api/notifications/${id}/read`, { method: 'PATCH' });
      setItems((prev) => prev?.map((n) => (n.id === id ? { ...n, isRead: true } : n)) ?? prev);
      setUnread((c) => Math.max(0, c - 1));
    } catch {
      // ignore
    }
  }

  async function markAllRead() {
    try {
      await apiJson('/api/notifications/read-all', { method: 'PATCH' });
      setItems((prev) => prev?.map((n) => ({ ...n, isRead: true })) ?? prev);
      setUnread(0);
    } catch {
      // ignore
    }
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn('relative', className)}
          aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
        >
          <Bell className="size-4" />
          {unread > 0 && (
            <span className="absolute right-1.5 top-1.5 flex size-2 items-center justify-center rounded-full bg-foreground ring-2 ring-background" />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="w-[360px] max-w-[calc(100vw-1rem)] p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <span className="text-sm font-medium">Notifications</span>
          {unread > 0 && (
            <Button variant="ghost" size="sm" className="h-7 gap-1.5 px-2 text-xs" onClick={markAllRead}>
              <Check className="size-3.5" />
              Mark all read
            </Button>
          )}
        </div>
        <ScrollArea className="max-h-[380px]">
          {loading || items === null ? (
            <div className="space-y-3 p-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="space-y-2">
                  <Skeleton className="h-3.5 w-2/3" />
                  <Skeleton className="h-3 w-full" />
                </div>
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <p className="text-sm font-medium">You're all caught up</p>
              <p className="mt-1 text-xs text-muted-foreground">New exam assignments, results and announcements show up here.</p>
            </div>
          ) : (
            <ul className="divide-y">
              {items.map((n) => {
                const inner = (
                  <div className="flex gap-3 px-4 py-3">
                    <span
                      aria-hidden="true"
                      className={cn('mt-1.5 size-1.5 shrink-0 rounded-full', n.isRead ? 'bg-transparent' : 'bg-foreground')}
                    />
                    <div className="min-w-0 flex-1">
                      <p className={cn('truncate text-sm', n.isRead ? 'text-muted-foreground' : 'font-medium')}>{n.title}</p>
                      <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{n.message}</p>
                      <p className="mt-1 text-[11px] tabular text-muted-foreground/80">{relativeTime(n.createdAt)}</p>
                    </div>
                  </div>
                );
                return (
                  <li key={n.id}>
                    {n.actionUrl ? (
                      <Link
                        href={n.actionUrl}
                        onClick={() => {
                          if (!n.isRead) markRead(n.id);
                          setOpen(false);
                        }}
                        className="block hover:bg-accent/60 focus-visible:bg-accent/60 outline-none"
                      >
                        {inner}
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => !n.isRead && markRead(n.id)}
                        className="block w-full text-left hover:bg-accent/60 focus-visible:bg-accent/60 outline-none"
                      >
                        {inner}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
