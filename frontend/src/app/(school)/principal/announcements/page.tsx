'use client';

import * as React from 'react';
import { Archive, ArchiveRestore, Megaphone, MoreHorizontal, Pencil, Plus, RotateCw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { AnnouncementDialog, type Announcement } from '@/components/school/announcements/announcement-dialog';
import { PrincipalOnly } from '@/components/school/people/people-shared';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { PageHeader } from '@/components/app/page-header';
import { Panel } from '@/components/app/panel';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { SearchInput, Toolbar } from '@/components/app/toolbar';
import { useSchool } from '@/components/shell/school-shell';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { api } from '@/lib/api';
import { serverErrorMessage } from '@/lib/error-handler';
import { formatDateTime, formatRelative, pluralize } from '@/lib/format';

const ALL = '__all__';
const LONG_MESSAGE = 240;

export default function PrincipalAnnouncementsPage() {
  const { principalMode } = useSchool();

  const [announcements, setAnnouncements] = React.useState<Announcement[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);

  const [search, setSearch] = React.useState('');
  const [status, setStatus] = React.useState(ALL);
  const [expanded, setExpanded] = React.useState<Set<string>>(new Set());

  const [composeOpen, setComposeOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Announcement | null>(null);
  const [toDelete, setToDelete] = React.useState<Announcement | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<Announcement[]>('/api/principal/announcements');
      setAnnouncements(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (principalMode) void load();
    else setLoading(false);
  }, [principalMode, load]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return announcements.filter((a) => {
      const matchText = !q || `${a.title} ${a.message} ${a.author ?? ''}`.toLowerCase().includes(q);
      const matchStatus = status === ALL || (status === 'archived' ? a.archived : !a.archived);
      return matchText && matchStatus;
    });
  }, [announcements, search, status]);

  const publishedCount = announcements.filter((a) => !a.archived).length;
  const archivedCount = announcements.length - publishedCount;
  const filtersActive = search.trim() !== '' || status !== ALL;

  async function setArchived(announcement: Announcement, archived: boolean) {
    const previous = announcements;
    setAnnouncements((prev) => prev.map((a) => (a.id === announcement.id ? { ...a, archived } : a)));
    try {
      await api.patch('/api/principal/announcements', {
        id: announcement.id,
        action: archived ? 'archive' : 'publish',
      });
      toast.success(archived ? 'Moved to archived' : 'Back in the active list');
    } catch (err) {
      setAnnouncements(previous);
      toast.error(serverErrorMessage(err, 'update'));
    }
  }

  async function remove(announcement: Announcement) {
    try {
      await api.delete(`/api/principal/announcements?id=${encodeURIComponent(announcement.id)}`);
      setAnnouncements((prev) => prev.filter((a) => a.id !== announcement.id));
      toast.success('Announcement deleted');
    } catch (err) {
      toast.error(serverErrorMessage(err, 'delete'));
      throw err;
    }
  }

  function toggleExpanded(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  if (!principalMode) {
    return <PrincipalOnly title="Announcements" what="Publishing announcements" />;
  }

  return (
    <>
      <PageHeader
        title="Announcements"
        description={
          loading
            ? 'Notices for everyone in the workspace.'
            : announcements.length === 0
              ? 'Notices for everyone in the workspace.'
              : `${pluralize(publishedCount, 'announcement')} in the active list${
                  archivedCount > 0 ? `, ${archivedCount} archived` : ''
                }.`
        }
        actions={
          <Button onClick={() => setComposeOpen(true)}>
            <Plus />
            New announcement
          </Button>
        }
      />

      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search title, message or author" />
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-48" aria-label="Filter by status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All announcements</SelectItem>
            <SelectItem value="published">Active</SelectItem>
            <SelectItem value="archived">Archived</SelectItem>
          </SelectContent>
        </Select>
        <Button variant="ghost" size="icon" onClick={() => void load()} aria-label="Refresh" className="ml-auto">
          <RotateCw className={loading ? 'animate-spin' : undefined} />
        </Button>
      </Toolbar>

      <Panel flush>
        {loading ? (
          <ListSkeleton rows={4} />
        ) : error ? (
          <ErrorState error={error} title="Announcements didn’t load" onRetry={() => void load()} />
        ) : filtered.length === 0 ? (
          filtersActive ? (
            <EmptyState
              title="No announcements match"
              description="Try a different search, or show all announcements."
              action={
                <Button
                  variant="ghost"
                  onClick={() => {
                    setSearch('');
                    setStatus(ALL);
                  }}
                >
                  Clear filters
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={Megaphone}
              title="No announcements yet"
              description="Publish a notice and it appears in every teacher's and student's announcements, and notifies the people you choose."
              action={
                <Button onClick={() => setComposeOpen(true)}>
                  <Plus />
                  New announcement
                </Button>
              }
            />
          )
        ) : (
          <ul className="divide-y">
            {filtered.map((announcement) => {
              const long = announcement.message.length > LONG_MESSAGE;
              const isExpanded = expanded.has(announcement.id);
              return (
                <li key={announcement.id} className="px-4 py-4 md:px-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-medium">{announcement.title}</h3>
                        {announcement.archived && <StatusBadge status="archived" />}
                      </div>
                      <p
                        className={`text-sm whitespace-pre-wrap text-muted-foreground ${
                          long && !isExpanded ? 'line-clamp-3' : ''
                        }`}
                      >
                        {announcement.message}
                      </p>
                      {long && (
                        <Button
                          type="button"
                          variant="link"
                          size="xs"
                          className="h-auto p-0"
                          onClick={() => toggleExpanded(announcement.id)}
                        >
                          {isExpanded ? 'Show less' : 'Show more'}
                        </Button>
                      )}
                      <p className="text-xs text-muted-foreground">
                        {announcement.author ?? 'Unknown author'} ·{' '}
                        <time dateTime={announcement.createdAt} title={formatDateTime(announcement.createdAt)} suppressHydrationWarning>
                          {formatRelative(announcement.createdAt)}
                        </time>
                      </p>
                    </div>

                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${announcement.title}`}>
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => setEditing(announcement)}>
                          <Pencil />
                          Edit
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onSelect={() => void setArchived(announcement, !announcement.archived)}
                        >
                          {announcement.archived ? <ArchiveRestore /> : <Archive />}
                          {announcement.archived ? 'Move back to active' : 'Archive'}
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem variant="destructive" onSelect={() => setToDelete(announcement)}>
                          <Trash2 />
                          Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <AnnouncementDialog
        open={composeOpen}
        onOpenChange={setComposeOpen}
        announcement={null}
        onSaved={(saved) => setAnnouncements((prev) => [saved, ...prev])}
      />

      <AnnouncementDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        announcement={editing}
        onSaved={(saved) => {
          setAnnouncements((prev) => prev.map((a) => (a.id === saved.id ? { ...a, ...saved } : a)));
          setEditing(null);
        }}
      />

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title="Delete this announcement?"
        description="It disappears from everyone's announcements. Notifications already sent stay in people's inboxes. This cannot be undone."
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (toDelete) await remove(toDelete);
        }}
      />
    </>
  );
}
