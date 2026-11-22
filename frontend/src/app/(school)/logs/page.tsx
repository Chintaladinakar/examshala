'use client';

import * as React from 'react';
import { Lock, RotateCw } from 'lucide-react';
import { TableEmptyRow, TableFrame, TableLoadingRows } from '@/components/app/data-table';
import { PageHeader } from '@/components/app/page-header';
import { EmptyState, ErrorState } from '@/components/app/states';
import { SearchInput, Toolbar } from '@/components/app/toolbar';
import { actionLabel, entityLabel } from '@/components/school/logs/actions';
import { LogDetailPopover } from '@/components/school/logs/log-detail-popover';
import type { LogRow } from '@/components/school/logs/types';
import { useSchool } from '@/components/shell/school-shell';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '@/lib/api';
import { initialsFor, roleLabel } from '@/lib/client-auth';
import { formatDateTime, formatRelative, pluralize } from '@/lib/format';

const ALL = '__all__';

const RANGES: { value: string; label: string; hours: number | null }[] = [
  { value: ALL, label: 'All time', hours: null },
  { value: '24h', label: 'Last 24 hours', hours: 24 },
  { value: '7d', label: 'Last 7 days', hours: 24 * 7 },
  { value: '30d', label: 'Last 30 days', hours: 24 * 30 },
];

export default function LogsPage() {
  const { isPrincipal } = useSchool();

  const [logs, setLogs] = React.useState<LogRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);
  const [search, setSearch] = React.useState('');
  const [action, setAction] = React.useState(ALL);
  const [actor, setActor] = React.useState(ALL);
  const [range, setRange] = React.useState(ALL);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<LogRow[]>('/api/logs');
      setLogs(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (!isPrincipal) {
      setLoading(false);
      return;
    }
    void load();
  }, [isPrincipal, load]);

  const actions = React.useMemo(() => {
    const set = new Set(logs.map((l) => l.actionType));
    return Array.from(set).sort((a, b) => actionLabel(a).localeCompare(actionLabel(b)));
  }, [logs]);

  const actors = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const l of logs) {
      if (l.User?.id) map.set(l.User.id, l.User.name);
    }
    return Array.from(map, ([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [logs]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    const hours = RANGES.find((r) => r.value === range)?.hours ?? null;
    const cutoff = hours === null ? null : Date.now() - hours * 3_600_000;
    return logs.filter((l) => {
      if (action !== ALL && l.actionType !== action) return false;
      if (actor !== ALL && l.User?.id !== actor) return false;
      if (cutoff !== null && new Date(l.timestamp).getTime() < cutoff) return false;
      if (q) {
        const haystack = `${actionLabel(l.actionType)} ${l.actionType} ${l.User?.name ?? ''} ${
          l.User?.email ?? ''
        } ${l.entityId}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [logs, search, action, actor, range]);

  if (!isPrincipal) {
    return (
      <>
        <PageHeader title="Activity log" description="Who changed what in this workspace." />
        <div className="rounded-xl border bg-card">
          <EmptyState
            icon={Lock}
            title="Only the principal can read the activity log"
            description="Switch back to principal view to see it. Your own actions are still recorded."
          />
        </div>
      </>
    );
  }

  const filtersActive = search.trim() !== '' || action !== ALL || actor !== ALL || range !== ALL;
  const columns = 5;

  return (
    <>
      <PageHeader
        title="Activity log"
        description={
          loading
            ? 'Who changed what in this workspace.'
            : `${pluralize(logs.length, 'event')} recorded. Newest first.`
        }
      />

      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search person, action or id" />
        <Select value={action} onValueChange={setAction}>
          <SelectTrigger className="w-44" aria-label="Filter by action">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All actions</SelectItem>
            {actions.map((a) => (
              <SelectItem key={a} value={a}>
                {actionLabel(a)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={actor} onValueChange={setActor}>
          <SelectTrigger className="w-40" aria-label="Filter by person">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Everyone</SelectItem>
            {actors.map((a) => (
              <SelectItem key={a.id} value={a.id}>
                {a.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={range} onValueChange={setRange}>
          <SelectTrigger className="w-36" aria-label="Filter by time">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {RANGES.map((r) => (
              <SelectItem key={r.value} value={r.value}>
                {r.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => void load()}
          aria-label="Refresh"
          className="ml-auto"
        >
          <RotateCw className={loading ? 'animate-spin' : undefined} />
        </Button>
      </Toolbar>

      {error && !loading ? (
        <TableFrame>
          <ErrorState error={error} onRetry={() => void load()} />
        </TableFrame>
      ) : (
        <TableFrame>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">When</TableHead>
                <TableHead>Action</TableHead>
                <TableHead className="hidden sm:table-cell">Person</TableHead>
                <TableHead className="hidden md:table-cell">Record</TableHead>
                <TableHead className="w-12 pr-4" aria-label="Details" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableLoadingRows columns={columns} />
              ) : filtered.length === 0 ? (
                logs.length === 0 ? (
                  <TableEmptyRow
                    columns={columns}
                    title="Nothing recorded yet"
                    description="Attendance, assignments, grading, materials and workspace changes appear here as people make them."
                  />
                ) : (
                  <TableEmptyRow
                    columns={columns}
                    title="No events match"
                    description="Try a wider time range, or clear the filters."
                    action={
                      filtersActive ? (
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={() => {
                            setSearch('');
                            setAction(ALL);
                            setActor(ALL);
                            setRange(ALL);
                          }}
                        >
                          Clear filters
                        </Button>
                      ) : undefined
                    }
                  />
                )
              ) : (
                filtered.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell className="py-3 pl-4">
                      <p className="whitespace-nowrap" suppressHydrationWarning>{formatRelative(l.timestamp)}</p>
                      <p className="whitespace-nowrap text-xs text-muted-foreground">
                        {formatDateTime(l.timestamp)}
                      </p>
                    </TableCell>
                    <TableCell className="py-3">
                      <p className="font-medium">{actionLabel(l.actionType)}</p>
                      <p className="text-xs text-muted-foreground sm:hidden">
                        {l.User?.name ?? 'Removed account'}
                      </p>
                    </TableCell>
                    <TableCell className="hidden py-3 sm:table-cell">
                      <span className="flex items-center gap-2.5">
                        <Avatar className="size-7 shrink-0 rounded-md">
                          <AvatarFallback className="rounded-md text-[11px]">
                            {initialsFor(l.User?.name)}
                          </AvatarFallback>
                        </Avatar>
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{l.User?.name ?? 'Removed account'}</span>
                          <span className="block truncate text-xs text-muted-foreground">{roleLabel(l.role)}</span>
                        </span>
                      </span>
                    </TableCell>
                    <TableCell className="hidden py-3 md:table-cell">
                      <p className="text-muted-foreground">{entityLabel(l.actionType)}</p>
                      <p className="truncate font-mono text-xs text-muted-foreground">{l.entityId}</p>
                    </TableCell>
                    <TableCell className="py-3 pr-4 text-right">
                      <LogDetailPopover log={l} />
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableFrame>
      )}
    </>
  );
}
