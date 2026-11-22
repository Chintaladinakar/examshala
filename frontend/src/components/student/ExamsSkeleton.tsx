import * as React from 'react';
import { Skeleton } from '@/components/ui/skeleton';

/** Shaped like the exams list: two panels of rows. */
export function ExamsSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading exams">
      {[3, 2].map((rows, panel) => (
        <div key={panel} className="overflow-hidden rounded-xl border bg-card">
          <div className="space-y-1.5 border-b px-4 py-3 md:px-5">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-3 w-56 max-w-full" />
          </div>
          <div className="divide-y">
            {Array.from({ length: rows }).map((_, i) => (
              <div
                key={i}
                className="flex flex-col gap-3 px-4 py-4 md:flex-row md:items-center md:justify-between md:px-5"
              >
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-4 w-56 max-w-full" />
                  <Skeleton className="h-3 w-40 max-w-full" />
                  <Skeleton className="h-3 w-48 max-w-full" />
                </div>
                <Skeleton className="h-9 w-full rounded-lg md:w-24" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
