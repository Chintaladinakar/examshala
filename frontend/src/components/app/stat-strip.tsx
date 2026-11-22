import * as React from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';

export type Stat = {
  label: React.ReactNode;
  value: React.ReactNode;
  /** Small line under the value: a comparison, a unit, or context. */
  hint?: React.ReactNode;
  /** Colours the hint: `up` success, `down` destructive. */
  trend?: 'up' | 'down' | 'flat';
  href?: string;
};

const colClass: Record<number, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-2',
  3: 'grid-cols-1 sm:grid-cols-3',
  4: 'grid-cols-2 md:grid-cols-4',
  5: 'grid-cols-2 md:grid-cols-5',
  6: 'grid-cols-2 md:grid-cols-3 xl:grid-cols-6',
};

/**
 * One hairline-divided strip of figures. Use at most one per screen and only
 * for numbers the reader acts on. Hairlines come from a 1px gap over the
 * border colour, so they stay exact at every column count.
 */
export function StatStrip({ stats, className }: { stats: Stat[]; className?: string }) {
  return (
    <dl
      className={cn(
        'grid gap-px overflow-hidden rounded-xl border bg-border',
        colClass[Math.min(stats.length, 6)] ?? colClass[4],
        className
      )}
    >
      {stats.map((s, i) => {
        const inner = (
          <>
            <dt className="text-xs text-muted-foreground">{s.label}</dt>
            <dd className="mt-2 text-2xl font-semibold tracking-[-0.03em] tabular">{s.value}</dd>
            {s.hint && (
              <dd
                className={cn(
                  'mt-1 text-xs tabular',
                  s.trend === 'up' ? 'text-success' : s.trend === 'down' ? 'text-destructive' : 'text-muted-foreground'
                )}
              >
                {s.hint}
              </dd>
            )}
          </>
        );
        return s.href ? (
          <Link
            key={i}
            href={s.href}
            className="block bg-card p-4 outline-none transition-colors hover:bg-accent/50 focus-visible:bg-accent/50 md:p-5"
          >
            {inner}
          </Link>
        ) : (
          <div key={i} className="bg-card p-4 md:p-5">
            {inner}
          </div>
        );
      })}
    </dl>
  );
}
