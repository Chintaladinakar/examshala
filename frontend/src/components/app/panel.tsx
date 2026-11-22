import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * The one surface container. Hairline border, no shadow, 12px radius.
 * Never nest a Panel inside another Panel; use a divided list or a
 * `PanelSection` instead.
 */
export function Panel({
  title,
  description,
  action,
  footer,
  className,
  bodyClassName,
  flush = false,
  children,
  as: Comp = 'section',
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  /** Remove body padding (for tables and divided lists that run edge to edge). */
  flush?: boolean;
  children?: React.ReactNode;
  as?: 'section' | 'div' | 'article';
}) {
  const hasHeader = title || description || action;
  return (
    <Comp className={cn('overflow-hidden rounded-xl border bg-card text-card-foreground', className)}>
      {hasHeader && (
        <div className="flex items-start justify-between gap-4 border-b px-4 py-3 md:px-5">
          <div className="min-w-0 space-y-0.5">
            {title && <h2 className="text-sm font-medium tracking-[-0.01em]">{title}</h2>}
            {description && <p className="text-xs text-muted-foreground">{description}</p>}
          </div>
          {action && <div className="flex shrink-0 items-center gap-1.5">{action}</div>}
        </div>
      )}
      <div className={cn(!flush && 'p-4 md:p-5', bodyClassName)}>{children}</div>
      {footer && <div className="border-t bg-muted/30 px-4 py-3 md:px-5">{footer}</div>}
    </Comp>
  );
}

/** A titled block inside a Panel, separated by a hairline. */
export function PanelSection({
  title,
  description,
  children,
  className,
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('border-t px-4 py-4 first:border-t-0 md:px-5', className)}>
      {(title || description) && (
        <div className="mb-3 space-y-0.5">
          {title && <h3 className="text-sm font-medium">{title}</h3>}
          {description && <p className="text-xs text-muted-foreground">{description}</p>}
        </div>
      )}
      {children}
    </div>
  );
}

/** Label / value rows for detail views. */
export function DetailList({
  items,
  className,
}: {
  items: { label: React.ReactNode; value: React.ReactNode }[];
  className?: string;
}) {
  return (
    <dl className={cn('divide-y text-sm', className)}>
      {items.map((it, i) => (
        <div key={i} className="grid grid-cols-[minmax(0,10rem)_1fr] gap-4 py-2.5 first:pt-0 last:pb-0">
          <dt className="text-muted-foreground">{it.label}</dt>
          <dd className="min-w-0 break-words text-foreground">{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}
