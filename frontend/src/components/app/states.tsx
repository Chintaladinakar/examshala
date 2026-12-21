'use client';

import * as React from 'react';
import { AlertTriangle, RotateCw, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Skeleton } from '@/components/ui/skeleton';
import { getUserFriendlyErrorMessage, type ErrorAction } from '@/lib/error-handler';
import { cn } from '@/lib/utils';

/* -------------------------------------------------------------------------- */
/* Empty                                                                       */
/* -------------------------------------------------------------------------- */

/**
 * Empty states teach the next action: say what will appear here and how to
 * make it appear. Pass the primary action as `action`.
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
  bordered = false,
}: {
  icon?: LucideIcon;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  /** Dashed outline, for empty states that stand alone on a page. */
  bordered?: boolean;
}) {
  return (
    <Empty className={cn('py-12', bordered && 'border', className)}>
      <EmptyHeader>
        {Icon && (
          <EmptyMedia variant="icon">
            <Icon />
          </EmptyMedia>
        )}
        <EmptyTitle>{title}</EmptyTitle>
        {description && <EmptyDescription>{description}</EmptyDescription>}
      </EmptyHeader>
      {action && <EmptyContent>{action}</EmptyContent>}
    </Empty>
  );
}

/* -------------------------------------------------------------------------- */
/* Error                                                                       */
/* -------------------------------------------------------------------------- */

export function ErrorState({
  error,
  title = 'This didn’t load',
  action = 'load',
  onRetry,
  className,
  compact = false,
}: {
  error: unknown;
  title?: string;
  action?: ErrorAction;
  onRetry?: () => void;
  className?: string;
  compact?: boolean;
}) {
  const message = getUserFriendlyErrorMessage(error, { action });
  if (compact) {
    return (
      <div
        role="alert"
        className={cn('flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm', className)}
      >
        <span className="flex min-w-0 items-center gap-2 text-destructive">
          <AlertTriangle className="size-4 shrink-0" />
          <span className="truncate">{message}</span>
        </span>
        {onRetry && (
          <Button size="sm" variant="ghost" onClick={onRetry} className="shrink-0">
            Retry
          </Button>
        )}
      </div>
    );
  }
  return (
    <Empty role="alert" className={cn('py-12', className)}>
      <EmptyHeader>
        <EmptyMedia variant="icon" className="bg-destructive/10 text-destructive">
          <AlertTriangle />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{message}</EmptyDescription>
      </EmptyHeader>
      {onRetry && (
        <EmptyContent>
          <Button variant="outline" onClick={onRetry}>
            <RotateCw />
            Try again
          </Button>
        </EmptyContent>
      )}
    </Empty>
  );
}

/* -------------------------------------------------------------------------- */
/* Skeletons                                                                   */
/* -------------------------------------------------------------------------- */

export function ListSkeleton({ rows = 5, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn('divide-y', className)} aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3.5 md:px-5">
          <Skeleton className="size-8 rounded-md" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-1/3" />
            <Skeleton className="h-3 w-1/2" />
          </div>
          <Skeleton className="h-6 w-16 rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 6, columns = 4, className }: { rows?: number; columns?: number; className?: string }) {
  return (
    <div className={cn('w-full', className)} aria-busy="true" aria-label="Loading">
      <div className="flex gap-4 border-b px-4 py-3">
        {Array.from({ length: columns }).map((_, i) => (
          <Skeleton key={i} className="h-3 flex-1" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex gap-4 border-b px-4 py-3.5 last:border-b-0">
          {Array.from({ length: columns }).map((_, c) => (
            <Skeleton key={c} className={cn('h-3.5 flex-1', c === 0 && 'max-w-[40%]')} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function StatSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div
      className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border md:grid-cols-4"
      aria-busy="true"
      aria-label="Loading"
    >
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="space-y-3 bg-card p-4 md:p-5">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-7 w-16" />
        </div>
      ))}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading">
      <div className="space-y-2">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <StatSkeleton />
      <div className="rounded-xl border bg-card">
        <TableSkeleton />
      </div>
    </div>
  );
}
