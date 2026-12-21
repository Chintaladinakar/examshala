import { ListSkeleton, StatSkeleton } from '@/components/app/states';
import { Skeleton } from '@/components/ui/skeleton';

/** Loading shape for the exam schedule: stats, filters, then grouped rows. */
export function ScheduleSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading">
      <StatSkeleton count={3} />
      <div>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Skeleton className="h-8 w-full sm:w-72" />
          <Skeleton className="h-8 w-48" />
        </div>
        <div className="rounded-xl border bg-card">
          <ListSkeleton rows={5} />
        </div>
      </div>
    </div>
  );
}
