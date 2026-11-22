import * as React from 'react';
import { StatSkeleton } from '@/components/app/states';
import { Skeleton } from '@/components/ui/skeleton';

/** Shaped like the assignments list: the figures, the filters, then two groups of rows. */
export function AssignmentsSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading assignments">
      <StatSkeleton />
      <div className="flex flex-wrap items-center gap-2">
        <Skeleton className="h-8 w-full rounded-lg sm:w-72" />
        <Skeleton className="h-8 w-40 rounded-lg" />
      </div>
      {[3, 2].map((rows, group) => (
        <div key={group} className="overflow-hidden rounded-xl border bg-card">
          <div className="space-y-1.5 border-b px-4 py-3 md:px-5">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-3 w-56 max-w-full" />
          </div>
          <div className="divide-y">
            {Array.from({ length: rows }).map((_, i) => (
              <div
                key={i}
                className="flex flex-col gap-3 px-4 py-4 md:flex-row md:items-center md:justify-between md:px-5"
              >
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-4 w-60 max-w-full" />
                  <Skeleton className="h-3 w-44 max-w-full" />
                  <Skeleton className="h-3 w-52 max-w-full" />
                </div>
                <Skeleton className="h-9 w-full rounded-lg md:w-28" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Shaped like the assignment detail screen: instructions, rubric, submission. */
export function AssignmentDetailSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading assignment">
      <div className="rounded-xl border bg-card p-4 md:p-5">
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-3.5 w-11/12" />
          <Skeleton className="h-3.5 w-9/12" />
        </div>
        <div className="mt-5 space-y-3 border-t pt-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-3.5 w-64 max-w-full" />
          ))}
        </div>
      </div>
      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="space-y-1.5 border-b px-4 py-3 md:px-5">
          <Skeleton className="h-3.5 w-36" />
          <Skeleton className="h-3 w-56 max-w-full" />
        </div>
        <div className="divide-y">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="space-y-2 px-4 py-3.5 md:px-5">
              <Skeleton className="h-3.5 w-48 max-w-full" />
              <Skeleton className="h-1 w-full rounded-full" />
            </div>
          ))}
        </div>
      </div>
      <div className="rounded-xl border bg-card p-4 md:p-5">
        <Skeleton className="h-24 w-full rounded-lg" />
        <Skeleton className="mt-4 h-9 w-36 rounded-lg" />
      </div>
    </div>
  );
}
