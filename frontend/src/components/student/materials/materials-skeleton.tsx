import * as React from 'react';
import { Skeleton } from '@/components/ui/skeleton';

/** Shaped like the materials screen: the filters, then two subject groups of rows. */
export function MaterialsSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading study materials">
      <div className="flex flex-wrap items-center gap-2">
        <Skeleton className="h-8 w-full rounded-lg sm:w-72" />
        <Skeleton className="h-8 w-40 rounded-lg" />
        <Skeleton className="h-8 w-36 rounded-lg" />
      </div>
      {[3, 2].map((rows, group) => (
        <div key={group} className="overflow-hidden rounded-xl border bg-card">
          <div className="space-y-1.5 border-b px-4 py-3 md:px-5">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-3 w-40" />
          </div>
          <div className="divide-y">
            {Array.from({ length: rows }).map((_, i) => (
              <div key={i} className="flex items-start gap-3 px-4 py-4 md:px-5">
                <Skeleton className="size-9 shrink-0 rounded-lg" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-4 w-56 max-w-full" />
                  <Skeleton className="h-3 w-40 max-w-full" />
                  <Skeleton className="h-3 w-48 max-w-full" />
                </div>
                <Skeleton className="hidden h-9 w-28 rounded-lg md:block" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
