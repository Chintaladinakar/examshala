import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Rendering of the exam attempt screen, used as illustration on the auth and
 * marketing pages. All content is synthetic sample data. Pass `clock`,
 * `savedLabel` and `timeShare` to animate it from a client wrapper.
 */
export function ExamAttemptPreview({
  className,
  clock = '42:18',
  savedLabel = 'Saved 2s ago',
  timeShare = 58,
  selected = 1,
}: {
  className?: string;
  clock?: string;
  savedLabel?: string;
  /** 0–100, share of time remaining, drawn as the rule under the top bar. */
  timeShare?: number;
  /** Index of the selected option in the visible question. */
  selected?: number;
}) {
  const answered = new Set([1, 2, 3, 5, 6, 7, 9, 10, 11, 12, 14]);
  const flagged = new Set([8]);
  const current = 13;

  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none w-full select-none overflow-hidden rounded-xl border bg-card text-card-foreground shadow-xl',
        className
      )}
    >
      <div className="flex items-center justify-between border-b px-5 py-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">Physics · Unit test 3</p>
          <p className="text-xs text-muted-foreground">Class 11 · Section B</p>
        </div>
        <div className="flex items-center gap-4">
          <span className="hidden items-center gap-1.5 text-xs text-muted-foreground tabular sm:flex">
            <Check className="size-3.5" />
            {savedLabel}
          </span>
          <span className="font-mono text-sm font-medium tabular">{clock}</span>
        </div>
      </div>
      <div className="h-px w-full bg-border">
        <div className="h-full bg-foreground transition-[width] duration-1000 ease-linear" style={{ width: `${timeShare}%` }} />
      </div>

      <div className="grid gap-0 md:grid-cols-[1fr_200px]">
        <div className="space-y-5 p-5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Question 13 of 20</span>
            <span>2 marks</span>
          </div>
          <p className="text-[15px] leading-relaxed">
            A ball is thrown vertically upward with a speed of 19.6 m/s. How long does it take to reach the highest point?
            Take g = 9.8 m/s².
          </p>
          <div className="space-y-2">
            {['1 s', '2 s', '3 s', '4 s'].map((opt, i) => {
              const isSelected = i === selected;
              return (
                <div
                  key={opt}
                  className={cn(
                    'flex items-center gap-3 rounded-lg border px-3.5 py-2.5 text-sm transition-colors duration-200',
                    isSelected ? 'border-foreground/60 bg-accent' : 'border-border'
                  )}
                >
                  <span
                    className={cn(
                      'flex size-5 items-center justify-center rounded-full border text-[11px] font-medium transition-colors duration-200',
                      isSelected ? 'border-foreground bg-foreground text-background' : 'text-muted-foreground'
                    )}
                  >
                    {String.fromCharCode(65 + i)}
                  </span>
                  {opt}
                </div>
              );
            })}
          </div>
        </div>

        <div className="hidden border-l p-5 md:block">
          <p className="mb-3 text-xs text-muted-foreground">11 of 20 answered</p>
          <div className="grid grid-cols-5 gap-1.5">
            {Array.from({ length: 20 }).map((_, i) => {
              const n = i + 1;
              const isAnswered = answered.has(n);
              const isFlagged = flagged.has(n);
              const isCurrent = n === current;
              return (
                <span
                  key={n}
                  className={cn(
                    'flex aspect-square items-center justify-center rounded-md border text-[11px] tabular',
                    isAnswered && 'border-transparent bg-foreground text-background',
                    isFlagged && 'border-warning text-warning',
                    isCurrent && 'ring-2 ring-foreground ring-offset-2 ring-offset-card',
                    !isAnswered && !isFlagged && 'text-muted-foreground'
                  )}
                >
                  {n}
                </span>
              );
            })}
          </div>
          <div className="mt-4 space-y-1.5 text-[11px] text-muted-foreground">
            <p className="flex items-center gap-2">
              <span className="size-2.5 rounded-sm bg-foreground" /> Answered
            </p>
            <p className="flex items-center gap-2">
              <span className="size-2.5 rounded-sm border border-warning" /> Marked for review
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
