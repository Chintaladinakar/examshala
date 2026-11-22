'use client';

import * as React from 'react';
import { BookOpen } from 'lucide-react';
import { Panel } from '@/components/app/panel';
import { EmptyState } from '@/components/app/states';
import { SearchInput, Toolbar } from '@/components/app/toolbar';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { initialsFor } from '@/lib/client-auth';
import type { StudentSubject } from '@/lib/student/data';

export function SubjectsInteractive({ subjects }: { subjects: StudentSubject[] }) {
  const [search, setSearch] = React.useState('');

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return subjects;
    return subjects.filter((s) =>
      `${s.name} ${s.code ?? ''} ${s.teachers.map((t) => t.name).join(' ')}`.toLowerCase().includes(q)
    );
  }, [subjects, search]);

  if (subjects.length === 0) {
    return (
      <Panel flush>
        <EmptyState
          icon={BookOpen}
          title="No subjects yet"
          description="Subjects appear once your school adds them to your class's department. Ask your class teacher if this stays empty."
        />
      </Panel>
    );
  }

  return (
    <>
      {subjects.length > 4 && (
        <Toolbar>
          <SearchInput value={search} onChange={setSearch} placeholder="Search subjects or teachers" />
        </Toolbar>
      )}

      <Panel flush>
        {filtered.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No subjects match"
            description={`Nothing in your classes matches “${search}”.`}
            action={
              <Button variant="ghost" onClick={() => setSearch('')}>
                Clear search
              </Button>
            }
          />
        ) : (
          <ul className="divide-y">
            {filtered.map((s) => (
              <li key={s.id} className="px-4 py-4 md:px-5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <h2 className="text-sm font-medium">{s.name}</h2>
                  {s.code && <span className="font-mono text-xs text-muted-foreground">{s.code}</span>}
                </div>

                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div>
                    <p className="text-xs text-muted-foreground">Teachers</p>
                    {s.teachers.length === 0 ? (
                      <p className="mt-1.5 text-sm text-muted-foreground">Not assigned yet</p>
                    ) : (
                      <ul className="mt-1.5 space-y-1.5">
                        {s.teachers.map((t) => (
                          <li key={t.id} className="flex items-center gap-2">
                            <Avatar className="size-6 rounded-md">
                              <AvatarFallback className="rounded-md text-[10px]">{initialsFor(t.name)}</AvatarFallback>
                            </Avatar>
                            <span className="min-w-0 truncate text-sm">{t.name}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div>
                    <p className="text-xs text-muted-foreground">Classes</p>
                    {s.classes.length === 0 ? (
                      <p className="mt-1.5 text-sm text-muted-foreground">—</p>
                    ) : (
                      <p className="mt-1.5 text-sm">{s.classes.map((c) => c.name).join(', ')}</p>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
