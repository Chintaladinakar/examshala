'use client';

import * as React from 'react';
import { Braces } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

/** One audit row as `/api/admin/logs` returns it. */
export type AuditLog = {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  action: string;
  entity: string;
  entityId: string | null;
  metadata?: unknown;
  createdAt: string;
};

/** `UPDATE_USER_STATUS` → "Update user status". The backend stores free-form codes. */
export function prettyAction(action: string | null | undefined): string {
  const raw = (action ?? '').replace(/[_-]+/g, ' ').trim().toLowerCase();
  if (!raw) return 'Unknown action';
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

/** `WORKSPACE` → "Workspace". */
export function prettyEntity(entity: string | null | undefined): string {
  const raw = (entity ?? '').replace(/[_-]+/g, ' ').trim().toLowerCase();
  if (!raw) return '—';
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export function hasMetadata(metadata: unknown): boolean {
  return Boolean(metadata) && typeof metadata === 'object' && Object.keys(metadata as object).length > 0;
}

/**
 * The raw metadata an audit row carries, behind a popover so the table stays
 * readable. Keys are rendered as a definition list, with the full JSON below for
 * anything nested.
 */
export function MetadataPopover({ metadata, label = 'Metadata' }: { metadata: unknown; label?: string }) {
  if (!hasMetadata(metadata)) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }
  const entries = Object.entries(metadata as Record<string, unknown>);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="h-7 px-2 text-xs text-muted-foreground">
          <Braces />
          {label}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <dl className="divide-y text-xs">
          {entries.map(([key, value]) => (
            <div key={key} className="grid grid-cols-[minmax(0,7rem)_1fr] gap-3 px-3 py-2">
              <dt className="truncate text-muted-foreground">{key}</dt>
              <dd className="min-w-0 break-words font-mono">
                {value === null || value === undefined
                  ? '—'
                  : typeof value === 'object'
                    ? JSON.stringify(value)
                    : String(value)}
              </dd>
            </div>
          ))}
        </dl>
      </PopoverContent>
    </Popover>
  );
}
