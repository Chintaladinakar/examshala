'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ClipboardList, FileText, Megaphone, Search, SearchX } from 'lucide-react';
import { Panel } from '@/components/app/panel';
import { EmptyState } from '@/components/app/states';
import { SearchInput, Toolbar } from '@/components/app/toolbar';
import { Button } from '@/components/ui/button';
import { formatDate, pluralize } from '@/lib/format';
import type { StudentSearchResults } from '@/lib/student/data';

type Row = { id: string; title: string; meta?: string; href?: string };

export function SearchBox({ initialQuery }: { initialQuery: string }) {
  const router = useRouter();
  const [value, setValue] = React.useState(initialQuery);
  const [pending, startTransition] = React.useTransition();

  React.useEffect(() => setValue(initialQuery), [initialQuery]);

  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        const q = value.trim();
        startTransition(() => {
          router.push(`/studentdashboard/search${q ? `?q=${encodeURIComponent(q)}` : ''}`);
        });
      }}
    >
      <Toolbar>
        <SearchInput
          value={value}
          onChange={setValue}
          placeholder="Search exams, materials, assignments, announcements"
          className="sm:w-96"
          autoFocus={!initialQuery}
        />
        <Button type="submit" variant="outline" size="sm" disabled={pending}>
          Search
        </Button>
      </Toolbar>
    </form>
  );
}

export function SearchResultsInteractive({ query, results }: { query: string; results: StudentSearchResults }) {
  const sections: Array<{ key: string; label: string; icon: typeof FileText; rows: Row[] }> = [
    {
      key: 'exams',
      label: 'Exams',
      icon: ClipboardList,
      rows: results.exams.map((e) => ({
        id: e.id,
        title: e.title,
        meta: e.examType ? e.examType.replace(/[_-]+/g, ' ') : undefined,
        href: `/studentdashboard/exams/${e.id}`,
      })),
    },
    {
      key: 'materials',
      label: 'Study materials',
      icon: FileText,
      rows: results.materials.map((m) => ({
        id: m.id,
        title: m.title,
        meta: [m.subject, m.type].filter(Boolean).join(' · ') || undefined,
      })),
    },
    {
      key: 'assignments',
      label: 'Assignments',
      icon: ClipboardList,
      rows: results.assignments.map((a) => ({
        id: a.id,
        title: a.title,
        meta: a.dueDate ? `Due ${formatDate(a.dueDate)}` : undefined,
      })),
    },
    {
      key: 'announcements',
      label: 'Announcements',
      icon: Megaphone,
      rows: results.announcements.map((n) => ({
        id: n.id,
        title: n.title,
        meta: n.createdAt ? formatDate(n.createdAt) : undefined,
        href: `/studentdashboard/announcements?search=${encodeURIComponent(n.title)}`,
      })),
    },
  ];

  const total = sections.reduce((sum, s) => sum + s.rows.length, 0);

  if (!query) {
    return (
      <Panel flush>
        <EmptyState
          icon={Search}
          title="Search your workspace"
          description="Type anything above to look through exams, study materials, assignments and announcements for your classes."
        />
      </Panel>
    );
  }

  if (total === 0) {
    return (
      <Panel flush>
        <EmptyState
          icon={SearchX}
          title={`Nothing found for “${query}”`}
          description="Check the spelling, or try a shorter word — search matches titles, subjects and topics."
        />
      </Panel>
    );
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        {pluralize(total, 'result')} for “{query}”
      </p>
      {sections.map((section) => {
        if (section.rows.length === 0) return null;
        const Icon = section.icon;
        return (
          <Panel
            key={section.key}
            title={section.label}
            description={pluralize(section.rows.length, 'match', 'matches')}
            flush
          >
            <ul className="divide-y">
              {section.rows.map((row) => {
                const body = (
                  <>
                    <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{row.title}</p>
                      {row.meta && <p className="mt-0.5 truncate text-xs text-muted-foreground">{row.meta}</p>}
                    </div>
                  </>
                );
                return (
                  <li key={`${section.key}-${row.id}`}>
                    {row.href ? (
                      <Link
                        href={row.href}
                        className="flex gap-3 px-4 py-3 outline-none transition-colors hover:bg-accent/50 focus-visible:bg-accent/50 md:px-5"
                      >
                        {body}
                      </Link>
                    ) : (
                      <div className="flex gap-3 px-4 py-3 md:px-5">{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </Panel>
        );
      })}
    </div>
  );
}
