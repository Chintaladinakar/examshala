'use client';

import * as React from 'react';
import { CalendarClock, MapPin, Plus, Video } from 'lucide-react';
import { EmptyState } from '@/components/app/states';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import {
  DAY_NAMES,
  DAY_SHORT,

  slotLabel,
  slotsAt,
  slotsOnDay,
  timeRange,
  type PeriodRow,
  type TimetableSlot,
} from './timetable-model';

type GridProps = {
  slots: TimetableSlot[];
  days: number[];
  periods: PeriodRow[];
  /** 0-6 once the browser has mounted; null during the server render. */
  today: number | null;
  canEdit: boolean;
  onEdit: (slot: TimetableSlot) => void;
  onAdd: (day: number, startTime: string, endTime: string) => void;
};

/* -------------------------------------------------------------------------- */
/* Week grid                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * The week as a grid: one row per period, one column per day. Hairlines come
 * from a 1px gap over the border colour, the same way StatStrip draws them.
 */
export function TimetableWeekGrid({ slots, days, periods, today, canEdit, onEdit, onAdd }: GridProps) {
  return (
    <div className="overflow-x-auto">
      <div
        className="grid min-w-[52rem] gap-px bg-border"
        style={{ gridTemplateColumns: `7rem repeat(${days.length}, minmax(0, 1fr))` }}
      >
        <div className="bg-card px-3 py-2" />
        {days.map((day) => (
          <div
            key={`head-${day}`}
            aria-current={today === day ? 'date' : undefined}
            className={cn(
              'bg-card px-3 py-2 text-sm font-medium',
              today === day ? 'text-foreground' : 'text-muted-foreground'
            )}
          >
            {DAY_NAMES[day]}
            {today === day && <span className="ml-1.5 text-xs font-normal text-muted-foreground">Today</span>}
          </div>
        ))}

        {periods.map((period) => (
          <React.Fragment key={period.key}>
            <div className="bg-card px-3 py-3 font-mono text-xs text-muted-foreground tabular">
              <span className="block">{period.startTime}</span>
              <span className="block">{period.endTime}</span>
            </div>
            {days.map((day) => {
              const cellSlots = slotsAt(slots, day, period.key);
              if (cellSlots.length === 0) {
                return (
                  <div key={`${period.key}-${day}`} className="group/cell relative bg-card">
                    {canEdit ? (
                      <button
                        type="button"
                        onClick={() => onAdd(day, period.startTime, period.endTime)}
                        aria-label={`Add a slot on ${DAY_NAMES[day]} at ${period.startTime}`}
                        className="flex h-full w-full items-center justify-center p-3 text-muted-foreground opacity-0 outline-none transition-opacity group-hover/cell:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                      >
                        <Plus className="size-4" />
                      </button>
                    ) : (
                      <div className="h-full w-full p-3" />
                    )}
                  </div>
                );
              }
              return (
                <div key={`${period.key}-${day}`} className="bg-card">
                  {cellSlots.map((slot) => (
                    <SlotCell key={slot.id} slot={slot} canEdit={canEdit} onEdit={onEdit} />
                  ))}
                </div>
              );
            })}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

function SlotCell({
  slot,
  canEdit,
  onEdit,
}: {
  slot: TimetableSlot;
  canEdit: boolean;
  onEdit: (slot: TimetableSlot) => void;
}) {
  const body = (
    <>
      <span className="block truncate text-sm font-medium">{slotLabel(slot)}</span>
      {slot.Teacher && <span className="block truncate text-xs text-muted-foreground">{slot.Teacher.name}</span>}
      {(slot.room || slot.meetingUrl) && (
        <span className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
          {slot.room && (
            <span className="flex min-w-0 items-center gap-1">
              <MapPin className="size-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{slot.room}</span>
            </span>
          )}
          {slot.meetingUrl && <Video className="size-3 shrink-0" aria-label="Has a meeting link" />}
        </span>
      )}
    </>
  );

  if (!canEdit) return <div className="p-3 text-left">{body}</div>;

  return (
    <button
      type="button"
      onClick={() => onEdit(slot)}
      aria-label={`Edit ${slotLabel(slot)} at ${timeRange(slot.startTime, slot.endTime)}`}
      className="block w-full p-3 text-left outline-none transition-colors hover:bg-accent/50 focus-visible:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
    >
      {body}
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/* Day list (phones)                                                           */
/* -------------------------------------------------------------------------- */

/** The same week, one day at a time, for screens too narrow for the grid. */
export function TimetableDayList({
  slots,
  days,
  today,
  canEdit,
  onEdit,
  onAdd,
  selectedDay,
  onSelectDay,
}: Omit<GridProps, 'periods'> & { selectedDay: number; onSelectDay: (day: number) => void }) {
  const daySlots = slotsOnDay(slots, selectedDay);

  return (
    <div className="space-y-3">
      <Tabs value={String(selectedDay)} onValueChange={(value) => onSelectDay(Number(value))}>
        <TabsList className="w-full justify-between">
          {days.map((day) => (
            <TabsTrigger
              key={day}
              value={String(day)}
              aria-current={today === day ? 'date' : undefined}
              aria-label={today === day ? `${DAY_NAMES[day]}, today` : DAY_NAMES[day]}
              className="px-1.5"
            >
              {DAY_SHORT[day]}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {daySlots.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title={`Nothing on ${DAY_NAMES[selectedDay]}`}
          description={
            canEdit ? 'Add the first period of the day.' : 'No periods are scheduled for this day.'
          }
          action={
            canEdit ? (
              <Button variant="outline" type="button" onClick={() => onAdd(selectedDay, '09:00', '09:45')}>
                <Plus />
                Add slot
              </Button>
            ) : undefined
          }
        />
      ) : (
        <ul className="divide-y">
          {daySlots.map((slot) => {
            const content = (
              <div className="flex w-full items-start gap-3 px-4 py-3 text-left">
                <span className="w-24 shrink-0 font-mono text-xs text-muted-foreground tabular">
                  <span className="block">{slot.startTime}</span>
                  <span className="block">{slot.endTime}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{slotLabel(slot)}</span>
                  {slot.Teacher && (
                    <span className="block truncate text-xs text-muted-foreground">{slot.Teacher.name}</span>
                  )}
                  {slot.room && (
                    <span className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                      <MapPin className="size-3 shrink-0" aria-hidden="true" />
                      <span className="truncate">{slot.room}</span>
                    </span>
                  )}
                </span>
              </div>
            );
            return (
              <li key={slot.id}>
                {canEdit ? (
                  <button
                    type="button"
                    onClick={() => onEdit(slot)}
                    aria-label={`Edit ${slotLabel(slot)} at ${timeRange(slot.startTime, slot.endTime)}`}
                    className="block w-full outline-none transition-colors hover:bg-accent/50 focus-visible:bg-accent/50"
                  >
                    {content}
                  </button>
                ) : (
                  content
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}


