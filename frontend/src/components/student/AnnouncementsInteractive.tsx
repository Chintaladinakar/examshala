'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Megaphone } from 'lucide-react';
import { EmptyState } from '@/components/app/states';
import { Panel } from '@/components/app/panel';
import { SearchInput, Toolbar } from '@/components/app/toolbar';
import { Button } from '@/components/ui/button';
import { formatDateTime, formatRelative } from '@/lib/format';
import type { StudentAnnouncement } from '@/lib/student/data';

/**
 * The announcement search runs on the server (`?search=`), so the input keeps
 * its own value and submits a navigation.
 */
export function AnnouncementsToolbar({ initialSearch }: { initialSearch: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [value, setValue] = React.useState(initialSearch);
  const [pending, startTransition] = React.useTransition();

  React.useEffect(() => {
    setValue(searchParams.get('search') ?? '');
  }, [searchParams]);

  function go(next: string) {
    const query = next.trim();
    startTransition(() => {
      router.push(`/studentdashboard/announcements${query ? `?search=${encodeURIComponent(query)}` : ''}`);
    });
  }

  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        go(value);
      }}
    >
      <Toolbar>
        <SearchInput
          value={value}
          onChange={(next) => {
            setValue(next);
            if (next === '') go('');
          }}
          placeholder="Search announcements"
        />
        <Button type="submit" variant="outline" size="sm" disabled={pending}>
          Search
        </Button>
      </Toolbar>
    </form>
  );
}

export function AnnouncementsList({
  announcements,
  search,
}: {
  announcements: StudentAnnouncement[];
  search: string;
}) {
  if (announcements.length === 0) {
    return (
      <Panel flush>
        {search ? (
          <EmptyState
            icon={Megaphone}
            title="No announcements match"
            description={`Nothing published so far mentions “${search}”.`}
            action={
              <Button variant="outline" asChild>
                <Link href="/studentdashboard/announcements">Clear search</Link>
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={Megaphone}
            title="No announcements yet"
            description="Notices your school publishes — exam dates, holidays, events — appear here."
          />
        )}
      </Panel>
    );
  }

  return (
    <Panel flush>
      <ul className="divide-y">
        {announcements.map((a) => (
          <li key={a.id} className="px-4 py-4 md:px-5">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
              <h2 className="text-sm font-medium">{a.title}</h2>
              <time
                dateTime={a.createdAt}
                title={formatDateTime(a.createdAt)}
                className="shrink-0 text-xs text-muted-foreground"
                suppressHydrationWarning
              >
                {formatRelative(a.createdAt)}
              </time>
            </div>
            {/* `actionUrl` carries the author's name for announcements, not a link
                (see frontend/src/app/api/principal/announcements/route.ts). */}
            {a.actionUrl && <p className="mt-0.5 text-xs text-muted-foreground">Posted by {a.actionUrl}</p>}
            {a.message && (
              <p className="mt-1.5 max-w-[80ch] text-sm leading-relaxed text-muted-foreground whitespace-pre-line">
                {a.message}
              </p>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
