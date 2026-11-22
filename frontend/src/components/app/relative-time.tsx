import * as React from 'react';
import { formatDateTime, formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * A timestamp written as "2 days ago", with the exact date and time on hover and for
 * screen readers.
 *
 * Use this anywhere a relative time is shown. `formatRelative` is read off the clock, so
 * a value rendered on the server and hydrated a moment later can legitimately disagree
 * once its age crosses a boundary ("19 hours ago" becoming "20 hours ago"), and React
 * reports that as a hydration mismatch. Both strings are correct — only the instant they
 * were read differs — so the element declares the difference intentional and carries the
 * exact instant in `dateTime` and the title. Reaching for `formatRelative` directly is
 * what reintroduces the warning; prefer this component, and where a plain string is
 * genuinely needed, mark the element that renders it `suppressHydrationWarning`.
 */
export function RelativeTime({
  value,
  className,
  prefix,
  empty = '—',
}: {
  value: string | number | Date | null | undefined;
  className?: string;
  /** Rendered inside the element, before the time — e.g. "asked". */
  prefix?: string;
  /** Shown when there is no value. */
  empty?: string;
}) {
  if (value === null || value === undefined || value === '') {
    return <span className={cn('text-muted-foreground', className)}>{empty}</span>;
  }
  const date = value instanceof Date ? value : new Date(value);
  const valid = !Number.isNaN(date.getTime());
  const absolute = formatDateTime(value);
  return (
    <time
      dateTime={valid ? date.toISOString() : undefined}
      title={absolute}
      className={cn('whitespace-nowrap', className)}
      suppressHydrationWarning
    >
      {prefix ? `${prefix} ` : null}
      {formatRelative(value)}
      <span className="sr-only"> ({absolute})</span>
    </time>
  );
}
