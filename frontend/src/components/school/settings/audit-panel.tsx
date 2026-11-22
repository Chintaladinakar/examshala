'use client';

import * as React from 'react';
import { ScrollText } from 'lucide-react';
import { TableEmptyRow, TableFrame, TableLoadingRows } from '@/components/app/data-table';
import { EmptyState } from '@/components/app/states';
import { SearchInput, Toolbar } from '@/components/app/toolbar';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatDateTime, formatRelative } from '@/lib/format';
import { AUDIT_MODULES, type AuditLogRow } from './settings-model';

const ALL = '__all__';

/**
 * The hundred most recent actions in this workspace, newest first, exactly as
 * the API returns them. There is no pagination behind it, so the panel says so
 * rather than implying the list is complete.
 */
export function AuditPanel({ logs, loading }: { logs: AuditLogRow[]; loading: boolean }) {
  const [search, setSearch] = React.useState('');
  const [module, setModule] = React.useState(ALL);

  const filtered = React.useMemo(() => {
    const query = search.trim().toLowerCase();
    return logs.filter((log) => {
      const matchesText =
        !query || `${log.action} ${log.user} ${log.email}`.toLowerCase().includes(query);
      const matchesModule = module === ALL || log.module === module;
      return matchesText && matchesModule;
    });
  }, [logs, search, module]);

  const filtersActive = search.trim() !== '' || module !== ALL;
  const modules = React.useMemo(() => {
    const seen = new Set(logs.map((log) => log.module));
    return AUDIT_MODULES.filter((name) => seen.has(name));
  }, [logs]);

  if (!loading && logs.length === 0) {
    return (
      <TableFrame>
        <EmptyState
          icon={ScrollText}
          title="Nothing recorded yet"
          description="Changes teachers and principals make — attendance, announcements, classes — are listed here as they happen."
        />
      </TableFrame>
    );
  }

  return (
    <>
      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search by action or person" />
        {modules.length > 1 && (
          <Select value={module} onValueChange={setModule}>
            <SelectTrigger className="w-44" aria-label="Filter by area">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All areas</SelectItem>
              {modules.map((name) => (
                <SelectItem key={name} value={name}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {filtersActive && (
          <Button
            variant="ghost"
            type="button"
            onClick={() => {
              setSearch('');
              setModule(ALL);
            }}
          >
            Clear filters
          </Button>
        )}
        <p className="ml-auto hidden text-xs text-muted-foreground sm:block">Last 100 actions</p>
      </Toolbar>

      <TableFrame>
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-4">Action</TableHead>
              <TableHead>Person</TableHead>
              <TableHead className="hidden sm:table-cell">Area</TableHead>
              <TableHead className="pr-4">When</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableLoadingRows columns={4} />
            ) : filtered.length === 0 ? (
              <TableEmptyRow
                columns={4}
                title="No actions match"
                description="Try a different search, or clear the area filter."
                action={
                  <Button
                    variant="ghost"
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setModule(ALL);
                    }}
                  >
                    Clear filters
                  </Button>
                }
              />
            ) : (
              filtered.map((log) => (
                <TableRow key={log.id}>
                  <TableCell className="pl-4 font-medium">{log.action}</TableCell>
                  <TableCell>
                    <p className="truncate">{log.user}</p>
                    <p className="truncate text-xs text-muted-foreground">{log.email}</p>
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground sm:table-cell">{log.module}</TableCell>
                  <TableCell className="pr-4 text-muted-foreground">
                    <span title={formatDateTime(log.date)} suppressHydrationWarning>{formatRelative(log.date)}</span>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableFrame>
    </>
  );
}
