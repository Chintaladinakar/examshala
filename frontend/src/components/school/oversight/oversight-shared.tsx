'use client';

import * as React from 'react';
import { formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * When the data on screen was read, kept honest by re-rendering on a timer so
 * "just now" turns into "3 minutes ago" without a reload. The timestamp comes
 * from the API, not from the browser clock.
 */
export function AsOf({
  at,
  prefix = 'Updated',
  className,
}: {
  at: string | null | undefined;
  prefix?: string;
  className?: string;
}) {
  const [, tick] = React.useState(0);

  React.useEffect(() => {
    if (!at) return;
    const id = window.setInterval(() => tick((n) => n + 1), 15_000);
    return () => window.clearInterval(id);
  }, [at]);

  if (!at) return null;
  return (
    <span className={cn('text-xs text-muted-foreground', className)} aria-live="polite" suppressHydrationWarning>
      {prefix} {formatRelative(at)}
    </span>
  );
}
