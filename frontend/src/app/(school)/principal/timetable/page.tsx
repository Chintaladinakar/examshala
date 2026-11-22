'use client';

import * as React from 'react';
import Link from 'next/link';
import { CalendarClock, LayoutGrid, Plus, RotateCw } from 'lucide-react';
import { PageHeader } from '@/components/app/page-header';
import { Panel } from '@/components/app/panel';
import { PrincipalOnly } from '@/components/app/principal-only';
import { EmptyState, ErrorState } from '@/components/app/states';
import { Toolbar } from '@/components/app/toolbar';
import { SlotDialog, type Option, type SlotDraftDefaults } from '@/components/school/timetable/slot-dialog';
import {
  periodRows,
  weekDays,
  type TimetableSlot,
} from '@/components/school/timetable/timetable-model';
import { TimetableDayList, TimetableWeekGrid } from '@/components/school/timetable/week-grid';
import { useSchool } from '@/components/shell/school-shell';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api';
import { pluralize } from '@/lib/format';

type ClassRow = { id: string; name: string };

const DEFAULT_SLOT: SlotDraftDefaults = { dayOfWeek: 1, startTime: '09:00', endTime: '09:45' };

/**
 * The weekly timetable of one class. The grid is the editor: a filled cell
 * opens the slot, an empty one adds a period at that day and time.
 */
export default function PrincipalTimetablePage() {
  const { principalMode } = useSchool();

  const [classes, setClasses] = React.useState<ClassRow[]>([]);
  const [subjects, setSubjects] = React.useState<Option[]>([]);
  const [teachers, setTeachers] = React.useState<Option[]>([]);
  const [classId, setClassId] = React.useState('');
  const [slots, setSlots] = React.useState<TimetableSlot[]>([]);

  const [loading, setLoading] = React.useState(true);
  const [slotsLoading, setSlotsLoading] = React.useState(false);
  const [error, setError] = React.useState<unknown>(null);
  const [slotsError, setSlotsError] = React.useState<unknown>(null);

  const [dialog, setDialog] = React.useState<{ slot: TimetableSlot | null; defaults: SlotDraftDefaults } | null>(
    null
  );

  // The browser clock only after mount, so the server and client agree on the
  // first paint and the "today" column cannot cause a hydration mismatch.
  const [today, setToday] = React.useState<number | null>(null);
  const [selectedDay, setSelectedDay] = React.useState(1);

  React.useEffect(() => {
    const day = new Date().getDay();
    setToday(day);
    if (day !== 0) setSelectedDay(day);
  }, []);

  const loadBase = React.useCallback(async () => {
    setLoading(true);
    try {
      const [classRows, subjectRows, teacherRows] = await Promise.all([
        api.get<ClassRow[]>('/api/classes'),
        api.get<Option[]>('/api/principal/subjects').catch(() => [] as Option[]),
        api.get<Option[]>('/api/principal/teachers').catch(() => [] as Option[]),
      ]);
      const list = (Array.isArray(classRows) ? classRows : []).map((row) => ({ id: row.id, name: row.name }));
      setClasses(list);
      setSubjects((Array.isArray(subjectRows) ? subjectRows : []).map((row) => ({ id: row.id, name: row.name })));
      setTeachers((Array.isArray(teacherRows) ? teacherRows : []).map((row) => ({ id: row.id, name: row.name })));
      setClassId((current) => current || list[0]?.id || '');
      setError(null);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSlots = React.useCallback(async (id: string) => {
    if (!id) {
      setSlots([]);
      return;
    }
    setSlotsLoading(true);
    try {
      const rows = await api.get<TimetableSlot[]>(`/api/timetable?classId=${encodeURIComponent(id)}`);
      setSlots(Array.isArray(rows) ? rows : []);
      setSlotsError(null);
    } catch (err) {
      setSlotsError(err);
      setSlots([]);
    } finally {
      setSlotsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (!principalMode) {
      setLoading(false);
      return;
    }
    void loadBase();
  }, [principalMode, loadBase]);

  React.useEffect(() => {
    if (principalMode && classId) void loadSlots(classId);
  }, [principalMode, classId, loadSlots]);

  const days = React.useMemo(() => weekDays(slots), [slots]);
  const periods = React.useMemo(() => periodRows(slots), [slots]);
  const selectedClass = classes.find((row) => row.id === classId) ?? null;

  // The phone view needs a day that exists in this week.
  React.useEffect(() => {
    if (!days.includes(selectedDay)) setSelectedDay(days[0] ?? 1);
  }, [days, selectedDay]);

  if (!principalMode) {
    return <PrincipalOnly title="Timetable" what="Building the class timetable" />;
  }

  const hasClasses = classes.length > 0;

  return (
    <>
      <PageHeader
        title="Timetable"
        description="Weekly periods for one class at a time, with the teacher and room for each."
        actions={
          <>
            <Button
              variant="ghost"
              size="icon"
              type="button"
              aria-label="Refresh"
              onClick={() => void loadSlots(classId)}
              disabled={!classId || slotsLoading}
            >
              <RotateCw className={slotsLoading ? 'animate-spin' : undefined} />
            </Button>
            <Button
              type="button"
              disabled={!classId}
              onClick={() => setDialog({ slot: null, defaults: DEFAULT_SLOT })}
            >
              <Plus />
              Add slot
            </Button>
          </>
        }
      />

      {error ? (
        <Panel>
          <ErrorState error={error} title="The timetable didn’t load" onRetry={() => void loadBase()} />
        </Panel>
      ) : loading ? (
        <Panel flush>
          <Skeleton className="h-[28rem] w-full rounded-none" />
        </Panel>
      ) : !hasClasses ? (
        <EmptyState
          bordered
          icon={LayoutGrid}
          title="No classes to schedule"
          description="A timetable belongs to a class. Create one, then come back to lay out its week."
          action={
            <Button asChild variant="outline">
              <Link href="/classes">Go to classes</Link>
            </Button>
          }
        />
      ) : (
        <>
          <Toolbar>
            <Select value={classId} onValueChange={setClassId}>
              <SelectTrigger className="w-56" aria-label="Choose a class">
                <SelectValue placeholder="Choose a class" />
              </SelectTrigger>
              <SelectContent>
                {classes.map((row) => (
                  <SelectItem key={row.id} value={row.id}>
                    {row.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {!slotsLoading && slots.length > 0 && (
              <p className="text-xs text-muted-foreground">
                {pluralize(slots.length, 'period')} across {pluralize(days.length, 'day')}
              </p>
            )}
          </Toolbar>

          {slotsError ? (
            <Panel>
              <ErrorState
                error={slotsError}
                title="This class timetable didn’t load"
                onRetry={() => void loadSlots(classId)}
              />
            </Panel>
          ) : slotsLoading ? (
            <Panel flush>
              <Skeleton className="h-[28rem] w-full rounded-none" />
            </Panel>
          ) : slots.length === 0 ? (
            <EmptyState
              bordered
              icon={CalendarClock}
              title={`No timetable for ${selectedClass?.name ?? 'this class'} yet`}
              description="Add the first period and the week builds itself around it: rows are times, columns are days."
              action={
                <Button type="button" onClick={() => setDialog({ slot: null, defaults: DEFAULT_SLOT })}>
                  <Plus />
                  Add the first slot
                </Button>
              }
            />
          ) : (
            <>
              <Panel flush className="hidden md:block">
                <TimetableWeekGrid
                  slots={slots}
                  days={days}
                  periods={periods}
                  today={today}
                  canEdit
                  onEdit={(slot) =>
                    setDialog({
                      slot,
                      defaults: {
                        dayOfWeek: slot.dayOfWeek,
                        startTime: slot.startTime,
                        endTime: slot.endTime,
                      },
                    })
                  }
                  onAdd={(day, startTime, endTime) =>
                    setDialog({ slot: null, defaults: { dayOfWeek: day, startTime, endTime } })
                  }
                />
              </Panel>

              <Panel flush className="md:hidden" bodyClassName="py-3">
                <TimetableDayList
                  slots={slots}
                  days={days}
                  today={today}
                  canEdit
                  selectedDay={selectedDay}
                  onSelectDay={setSelectedDay}
                  onEdit={(slot) =>
                    setDialog({
                      slot,
                      defaults: {
                        dayOfWeek: slot.dayOfWeek,
                        startTime: slot.startTime,
                        endTime: slot.endTime,
                      },
                    })
                  }
                  onAdd={(day, startTime, endTime) =>
                    setDialog({ slot: null, defaults: { dayOfWeek: day, startTime, endTime } })
                  }
                />
              </Panel>
            </>
          )}
        </>
      )}

      {dialog && classId && (
        <SlotDialog
          open
          onOpenChange={(next) => {
            if (!next) setDialog(null);
          }}
          classId={classId}
          className={selectedClass?.name ?? ''}
          subjects={subjects}
          teachers={teachers}
          slot={dialog.slot}
          defaults={dialog.defaults}
          onSaved={() => void loadSlots(classId)}
          onDeleted={(id) => setSlots((prev) => prev.filter((slot) => slot.id !== id))}
        />
      )}
    </>
  );
}
