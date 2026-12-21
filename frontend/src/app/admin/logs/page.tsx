'use client';

import * as React from 'react';
import { RotateCw } from 'lucide-react';
import { MetadataPopover, prettyAction, prettyEntity, type AuditLog } from '@/components/admin/audit';
import { RelativeTime } from '@/components/app/relative-time';
import { TableEmptyRow, TableFrame, TableLoadingRows } from '@/components/app/data-table';
import { PageHeader } from '@/components/app/page-header';
import { ErrorState } from '@/components/app/states';
import { SearchInput, Toolbar } from '@/components/app/toolbar';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '@/lib/api';
import { formatNumber, pluralize } from '@/lib/format';

const ALL = '__all__';
const COLUMNS = 5;
/** The backend caps `/api/admin/logs` at the 200 most recent entries. */
const SERVER_LIMIT = 200;

export default function AdminLogsPage() {
  const [logs, setLogs] = React.useState<AuditLog[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<unknown>(null);
  const [search, setSearch] = React.useState('');
  const [actionFilter, setActionFilter] = React.useState(ALL);
  const [entityFilter, setEntityFilter] = React.useState(ALL);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<AuditLog[]>('/api/proxy/api/admin/logs');
      setLogs(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  // The action and entity vocabularies are free-form strings, so the filters are
  // built from what is actually in the log rather than a hardcoded list.
  const actions = React.useMemo(
    () => Array.from(new Set(logs.map((l) => l.action).filter(Boolean))).sort(),
    [logs]
  );
  const entities = React.useMemo(
    () => Array.from(new Set(logs.map((l) => l.entity).filter(Boolean))).sort(),
    [logs]
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((l) => {
      const matchesText =
        !q || `${l.userName ?? ''} ${l.userEmail ?? ''} ${l.userId ?? ''} ${l.entityId ?? ''}`.toLowerCase().includes(q);
      const matchesAction = actionFilter === ALL || l.action === actionFilter;
      const matchesEntity = entityFilter === ALL || l.entity === entityFilter;
      return matchesText && matchesAction && matchesEntity;
    });
  }, [logs, search, actionFilter, entityFilter]);

  return (
    <>
      <PageHeader
        title="Audit log"
        description={
          // Not just `loading`: on a failed load the list is empty, and a count
          // derived from it would state a figure the server never returned.
          loading || error
            ? 'Who changed what across the platform.'
            : `The ${pluralize(logs.length, 'most recent event')} recorded across the platform.`
        }
        actions={
          <Button variant="outline" onClick={() => void load()}>
            <RotateCw className={loading ? 'animate-spin' : undefined} />
            Refresh
          </Button>
        }
      />

      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search by actor or target ID" />
        <Select value={actionFilter} onValueChange={setActionFilter}>
          <SelectTrigger className="w-52" size="sm" aria-label="Filter by action">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All actions</SelectItem>
            {actions.map((a) => (
              <SelectItem key={a} value={a}>
                {prettyAction(a)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={entityFilter} onValueChange={setEntityFilter}>
          <SelectTrigger className="w-40" size="sm" aria-label="Filter by entity">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All targets</SelectItem>
            {entities.map((e) => (
              <SelectItem key={e} value={e}>
                {prettyEntity(e)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Toolbar>

      {error && !loading ? (
        <TableFrame>
          <ErrorState error={error} title="The audit log didn’t load" onRetry={() => void load()} />
        </TableFrame>
      ) : (
        <TableFrame>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">Event</TableHead>
                <TableHead>Actor</TableHead>
                <TableHead className="hidden md:table-cell">Target</TableHead>
                <TableHead>When</TableHead>
                <TableHead className="w-24 pr-4 text-right">Details</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableLoadingRows columns={COLUMNS} />
              ) : filtered.length === 0 ? (
                logs.length === 0 ? (
                  <TableEmptyRow
                    columns={COLUMNS}
                    title="No events recorded"
                    description="Approving a workspace, inviting someone or changing an account writes an entry here."
                  />
                ) : (
                  <TableEmptyRow
                    columns={COLUMNS}
                    title="No events match"
                    description="Try a different search, or clear the action and target filters."
                    action={
                      <Button
                        variant="ghost"
                        onClick={() => {
                          setSearch('');
                          setActionFilter(ALL);
                          setEntityFilter(ALL);
                        }}
                      >
                        Clear filters
                      </Button>
                    }
                  />
                )
              ) : (
                filtered.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell className="pl-4 font-medium">{prettyAction(l.action)}</TableCell>
                    <TableCell className="max-w-[16rem]">
                      <div className="min-w-0">
                        <p className="truncate">{l.userName || 'System'}</p>
                        <p className="truncate text-xs text-muted-foreground">{l.userEmail || l.userId}</p>
                      </div>
                    </TableCell>
                    <TableCell className="hidden max-w-[16rem] md:table-cell">
                      <div className="min-w-0">
                        <p className="truncate">{prettyEntity(l.entity)}</p>
                        {l.entityId && (
                          <p className="truncate font-mono text-xs text-muted-foreground">{l.entityId}</p>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      <RelativeTime value={l.createdAt} />
                    </TableCell>
                    <TableCell className="pr-4 text-right">
                      <MetadataPopover metadata={l.metadata} />
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableFrame>
      )}

      {!loading && !error && logs.length >= SERVER_LIMIT && (
        <p className="mt-4 text-xs text-muted-foreground">
          Showing the {formatNumber(SERVER_LIMIT)} most recent events. Older entries are kept in the database but are
          not served here.
        </p>
      )}
    </>
  );
}
