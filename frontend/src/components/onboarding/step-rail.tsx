import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * The same thin progress rule the sign-up screen uses, so a multi-step
 * onboarding form reads as a continuation of sign-up rather than a new idea.
 */
export function StepRail({
  current,
  total,
  label,
  className,
}: {
  /** 1-based. */
  current: number;
  total: number;
  label?: string;
  className?: string;
}) {
  return (
    <div className={cn('space-y-2', className)}>
      <div className="flex items-center gap-1.5" aria-label={`Step ${current} of ${total}`}>
        {Array.from({ length: total }).map((_, i) => (
          <span
            key={i}
            className={cn(
              'h-0.5 flex-1 rounded-full transition-colors duration-300 ease-[var(--ease-out-expo)]',
              i < current ? 'bg-foreground' : 'bg-border'
            )}
          />
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        <span className="tabular">
          Step {current} of {total}
        </span>
        {label ? ` · ${label}` : ''}
      </p>
    </div>
  );
}
