'use client';

import * as React from 'react';
import { Lock } from 'lucide-react';
import { TableFrame, TableLoadingRows } from '@/components/app/data-table';
import { StatusBadge } from '@/components/app/status-badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { initialsFor } from '@/lib/client-auth';
import { cn } from '@/lib/utils';

export const MARKS = ['present', 'absent', 'late'] as const;
export type Mark = (typeof MARKS)[number];

export type AttendanceRecord = {
  id: string;
  status: string;
  isLocked: boolean;
  createdAt: string;
};

export type RosterStudent = {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
  attendance: AttendanceRecord | null;
};

const MARK_LABEL: Record<Mark, string> = { present: 'Present', absent: 'Absent', late: 'Late' };

/** Selected-state colour per mark. Status tokens only, matching StatusBadge. */
const MARK_ON: Record<Mark, string> = {
  present: 'data-[state=on]:border-success/40 data-[state=on]:bg-success/10 data-[state=on]:text-success',
  absent:
    'data-[state=on]:border-destructive/40 data-[state=on]:bg-destructive/10 data-[state=on]:text-destructive',
  late: 'data-[state=on]:border-warning/40 data-[state=on]:bg-warning/10 data-[state=on]:text-warning',
};

/** Keys that set a mark on the focused row. */
const KEY_TO_MARK: Record<string, Mark> = { p: 'present', a: 'absent', l: 'late' };

/**
 * The Present / Absent / Late control for one student. Rendered twice per row:
 * in its own column from `sm` up, and under the name below it, where there is
 * no width for a third column.
 */
function MarkToggle({
  student,
  current,
  locked,
  onMark,
  full = false,
}: {
  student: RosterStudent;
  current: string;
  locked: boolean;
  onMark: (studentId: string, mark: Mark) => void;
  /** Fill the row's width, for the stacked phone layout. */
  full?: boolean;
}) {
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      spacing={0}
      value={current}
      disabled={locked}
      onValueChange={(value) => value && onMark(student.id, value as Mark)}
      aria-label={`Attendance for ${student.name}`}
      className={full ? 'w-full' : undefined}
    >
      {MARKS.map((mark) => (
        <ToggleGroupItem
          key={mark}
          value={mark}
          aria-label={MARK_LABEL[mark]}
          className={cn('px-3', full && 'flex-1', MARK_ON[mark])}
        >
          {MARK_LABEL[mark]}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

function focusRow(container: HTMLElement | null, index: number) {
  if (!container) return;
  const rows = container.querySelectorAll<HTMLElement>('[data-roster-row]');
  const row = rows[index];
  row?.querySelector<HTMLElement>('button:not([disabled])')?.focus();
}

/**
 * The marking roster. Each student has one segmented Present / Absent / Late
 * control; changes stay local until the page saves them.
 */
export function RosterTable({
  students,
  draft,
  baseline,
  onMark,
  loading,
  canOverrideLock,
  empty,
}: {
  students: RosterStudent[];
  /** Pending status per student id. */
  draft: Record<string, string>;
  /** Status stored on the server per student id. */
  baseline: Record<string, string>;
  onMark: (studentId: string, mark: Mark) => void;
  loading: boolean;
  /** Principals may rewrite locked records. */
  canOverrideLock: boolean;
  empty: React.ReactNode;
}) {
  const bodyRef = React.useRef<HTMLTableSectionElement>(null);

  function onKeyDown(event: React.KeyboardEvent<HTMLTableSectionElement>) {
    const mark = KEY_TO_MARK[event.key.toLowerCase()];
    if (!mark || event.metaKey || event.ctrlKey || event.altKey) return;
    const row = (event.target as HTMLElement).closest<HTMLElement>('[data-roster-row]');
    const studentId = row?.dataset.rosterRow;
    if (!studentId) return;
    const student = students.find((s) => s.id === studentId);
    if (!student) return;
    if (student.attendance?.isLocked && !canOverrideLock) return;
    event.preventDefault();
    onMark(studentId, mark);
    const index = students.findIndex((s) => s.id === studentId);
    window.requestAnimationFrame(() => focusRow(bodyRef.current, index + 1));
  }

  return (
    <TableFrame>
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="pl-4">Student</TableHead>
            {/* Marking is the whole point of this screen, and three buttons, a
                name and a status do not fit across a 360px phone. Below `sm`
                the marks move under the name instead of off the side, and the
                state column goes: a locked row says so under the name, and
                unsaved marks are counted in the save bar. */}
            <TableHead className="hidden sm:table-cell">Mark</TableHead>
            <TableHead className="hidden w-28 pr-4 text-right md:table-cell">State</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody ref={bodyRef} onKeyDown={onKeyDown}>
          {loading ? (
            <TableLoadingRows columns={3} />
          ) : students.length === 0 ? (
            <>{empty}</>
          ) : (
            students.map((student) => {
              const saved = baseline[student.id] ?? '';
              const current = draft[student.id] ?? '';
              const locked = Boolean(student.attendance?.isLocked) && !canOverrideLock;
              const changed = current !== saved;
              const otherStatus = current && !(MARKS as readonly string[]).includes(current);
              return (
                <TableRow key={student.id} data-roster-row={student.id}>
                  <TableCell className="pl-4">
                    <div className="flex items-center gap-3">
                      <Avatar className="size-7 rounded-md">
                        <AvatarFallback className="rounded-md text-[11px]">
                          {initialsFor(student.name)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 truncate font-medium">
                          {student.name}
                          {student.isActive === false && (
                            <span className="shrink-0 text-xs font-normal text-muted-foreground">Inactive</span>
                          )}
                        </p>
                        <p className="hidden truncate text-xs text-muted-foreground sm:block">
                          {student.email}
                        </p>
                        {/* The state column is gone below `md`, so what it
                            would have said goes here. Leave and half day have
                            no button of their own: without the badge the row
                            would read as unmarked. */}
                        {(locked || otherStatus) && (
                          <span className="mt-1 flex flex-wrap items-center gap-2 md:hidden">
                            {locked && (
                              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                                <Lock className="size-3" />
                                Locked
                              </span>
                            )}
                            {otherStatus && <StatusBadge status={current} />}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="mt-2.5 sm:hidden">
                      <MarkToggle student={student} current={current} locked={locked} onMark={onMark} full />
                    </div>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    <MarkToggle student={student} current={current} locked={locked} onMark={onMark} />
                  </TableCell>
                  <TableCell className="hidden pr-4 text-right md:table-cell">
                    {locked ? (
                      <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Lock className="size-3.5" />
                        Locked
                      </span>
                    ) : otherStatus ? (
                      <StatusBadge status={current} />
                    ) : changed ? (
                      <span className="text-xs text-muted-foreground">Unsaved</span>
                    ) : saved ? null : (
                      <span className="text-xs text-muted-foreground">Not marked</span>
                    )}
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
    </TableFrame>
  );
}
