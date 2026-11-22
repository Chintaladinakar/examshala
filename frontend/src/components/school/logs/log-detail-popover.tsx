'use client';

import * as React from 'react';
import { Info } from 'lucide-react';
import { DetailList } from '@/components/app/panel';
import { Button } from '@/components/ui/button';
import { CopyButton } from '@/components/ui/copy-button';
import { Popover, PopoverContent, PopoverHeader, PopoverTitle, PopoverTrigger } from '@/components/ui/popover';
import { roleLabel } from '@/lib/client-auth';
import { formatDateTime } from '@/lib/format';
import { actionLabel, entityLabel } from './actions';
import type { LogRow } from './types';

/** Everything the log row stores, including the raw keys, on demand. */
export function LogDetailPopover({ log }: { log: LogRow }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="icon-sm" aria-label={`Details of ${actionLabel(log.actionType)}`}>
          <Info />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80">
        <PopoverHeader>
          <PopoverTitle>{actionLabel(log.actionType)}</PopoverTitle>
        </PopoverHeader>
        <DetailList
          className="[&>div]:grid-cols-[6.5rem_1fr]"
          items={[
            { label: 'When', value: formatDateTime(log.timestamp) },
            {
              label: 'Who',
              value: (
                <span className="block">
                  <span className="block">{log.User?.name ?? 'Removed account'}</span>
                  {log.User?.email && (
                    <span className="block text-xs text-muted-foreground">{log.User.email}</span>
                  )}
                </span>
              ),
            },
            { label: 'Role', value: roleLabel(log.role) },
            {
              label: entityLabel(log.actionType),
              value: (
                <span className="flex items-center gap-1">
                  <span className="min-w-0 truncate font-mono text-xs">{log.entityId}</span>
                  <CopyButton value={log.entityId} size="icon-xs" className="shrink-0" />
                </span>
              ),
            },
            { label: 'Event key', value: <span className="font-mono text-xs">{log.actionType}</span> },
          ]}
        />
      </PopoverContent>
    </Popover>
  );
}
