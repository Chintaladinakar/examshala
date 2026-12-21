'use client';

// Kept under its original name; the implementation lives in lib/error-handler.
export { serverErrorMessage as serverMessage } from '@/lib/error-handler';

import * as React from 'react';
import { SearchInput } from '@/components/app/toolbar';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Checkbox } from '@/components/ui/checkbox';
import { initialsFor } from '@/lib/client-auth';
import { cn } from '@/lib/utils';

export type Option = { id: string; name: string };

// Moved to the shared app primitives; re-exported so existing imports keep working.
export { PrincipalOnly } from '@/components/app/principal-only';


/** Name with avatar and a secondary line, for the first column of a people table. */
export function PersonCell({
  name,
  secondary,
  secondaryClassName,
}: {
  name: string;
  secondary?: React.ReactNode;
  /** Use to hide the secondary line at wider breakpoints when a column repeats it. */
  secondaryClassName?: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <Avatar className="size-7 shrink-0 rounded-md">
        <AvatarFallback className="rounded-md text-[11px]">{initialsFor(name)}</AvatarFallback>
      </Avatar>
      <div className="min-w-0">
        <p className="truncate font-medium">{name}</p>
        {secondary ? <p className={cn('truncate text-xs text-muted-foreground', secondaryClassName)}>{secondary}</p> : null}
      </div>
    </div>
  );
}

/** Up to `max` names as plain text, then "+N more". Falls back to a dash. */
export function NameList({ items, max = 2 }: { items: Option[]; max?: number }) {
  if (items.length === 0) return <span className="text-muted-foreground">—</span>;
  const shown = items.slice(0, max);
  const rest = items.length - shown.length;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-1">
      {shown.map((item) => (
        <span key={item.id} className="rounded border px-1.5 py-0.5 text-xs">
          {item.name}
        </span>
      ))}
      {rest > 0 && <span className="text-xs text-muted-foreground">+{rest} more</span>}
    </span>
  );
}

/** Searchable checkbox list for picking several classes or subjects. */
export function MultiSelectList({
  label,
  items,
  selected,
  onChange,
  searchPlaceholder,
  emptyText,
  id,
}: {
  label: string;
  items: Option[];
  selected: string[];
  onChange: (next: string[]) => void;
  searchPlaceholder: string;
  emptyText: string;
  id: string;
}) {
  const [query, setQuery] = React.useState('');
  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? items.filter((i) => i.name.toLowerCase().includes(q)) : items;
  }, [items, query]);

  function toggle(itemId: string, checked: boolean) {
    onChange(checked ? [...selected, itemId] : selected.filter((v) => v !== itemId));
  }

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-muted-foreground tabular">{selected.length} selected</p>
      </div>
      {items.length > 6 && (
        <SearchInput value={query} onChange={setQuery} placeholder={searchPlaceholder} className="w-full sm:w-full" />
      )}
      {/* A height that cuts a row in half when the list scrolls, so it is
          visible that there is more below. */}
      <div className="max-h-60 divide-y overflow-y-auto rounded-lg border">
        {items.length === 0 ? (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">{emptyText}</p>
        ) : filtered.length === 0 ? (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">Nothing matches “{query}”.</p>
        ) : (
          filtered.map((item) => {
            const checkboxId = `${id}-${item.id}`;
            return (
              <label
                key={item.id}
                htmlFor={checkboxId}
                className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm transition-colors hover:bg-accent/50"
              >
                <Checkbox
                  id={checkboxId}
                  checked={selected.includes(item.id)}
                  onCheckedChange={(checked) => toggle(item.id, checked === true)}
                />
                <span className="min-w-0 truncate">{item.name}</span>
              </label>
            );
          })
        )}
      </div>
    </div>
  );
}
