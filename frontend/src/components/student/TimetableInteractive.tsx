'use client';

import * as React from 'react';
import { CalendarClock, MapPin, Video } from 'lucide-react';
import { Panel } from '@/components/app/panel';
import { EmptyState } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';
import type { StudentTimetableSlot } from '@/lib/student/data';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** Monday-first; Sunday last. */
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

function toMinutes(time: string): number {
  const [h, m] = time.split(':');
  const hours = Number.parseInt(h ?? '', 10);
  const minutes = Number.parseInt(m ?? '', 10);
  if (!Number.isFinite(hours)) return -1;
  return hours * 60 + (Number.isFinite(minutes) ? minutes : 0);
}

export function TimetableInteractive({ slots, showClass }: { slots: StudentTimetableSlot[]; showClass: boolean }) {
  // Resolved after mount so the server and the first client render agree.
  const [now, setNow] = React.useState<{ day: number; minutes: number } | null>(null);
  React.useEffect(() => {
    const tick = () => {
      const d = new Date();
      setNow({ day: d.getDay(), minutes: d.getHours() * 60 + d.getMinutes() });
    };
    tick();
    const id = window.setInterval(tick, 60_000);
    return () => window.clearInterval(id);
  }, []);

  const byDay = React.useMemo(() => {
    const map = new Map<number, StudentTimetableSlot[]>();
    for (const s of slots) {
      const list = map.get(s.dayOfWeek);
      if (list) list.push(s);
      else map.set(s.dayOfWeek, [s]);
    }
    for (const list of map.values()) list.sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime));
    return map;
  }, [slots]);

  const days = React.useMemo(() => DAY_ORDER.filter((d) => byDay.has(d)), [byDay]);
  const [selectedDay, setSelectedDay] = React.useState<number | null>(null);
  const activeDay = selectedDay ?? (now && days.includes(now.day) ? now.day : (days[0] ?? 1));

  const currentSlotId = React.useMemo(() => {
    if (!now) return null;
    const today = byDay.get(now.day) ?? [];
    const match = today.find((s) => {
      const start = toMinutes(s.startTime);
      const end = toMinutes(s.endTime);
      return start >= 0 && end >= 0 && now.minutes >= start && now.minutes < end;
    });
    return match?.id ?? null;
  }, [byDay, now]);

  if (slots.length === 0) {
    return (
      <Panel flush>
        <EmptyState
          icon={CalendarClock}
          title="No timetable published yet"
          description="When your school publishes the weekly timetable for your class, every period shows up here."
        />
      </Panel>
    );
  }

  return (
    <div className="space-y-4">
      {/* Phone: one day at a time. */}
      <div className="md:hidden">
        <ToggleGroup
          type="single"
          value={String(activeDay)}
          onValueChange={(v) => v && setSelectedDay(Number(v))}
          variant="outline"
          className="w-full overflow-x-auto"
          aria-label="Day of the week"
        >
          {days.map((d) => (
            <ToggleGroupItem key={d} value={String(d)} className="flex-1 px-3" aria-label={DAY_NAMES[d]}>
              {DAY_NAMES[d]!.slice(0, 3)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        <Panel
          className="mt-4"
          flush
          title={DAY_NAMES[activeDay]}
          action={now?.day === activeDay ? <StatusBadge tone="info" dot={false}>Today</StatusBadge> : undefined}
        >
          <SlotList
            slots={byDay.get(activeDay) ?? []}
            currentSlotId={currentSlotId}
            showClass={showClass}
            isToday={now?.day === activeDay}
          />
        </Panel>
      </div>

      {/* Desktop: the whole week. */}
      <div className="hidden overflow-hidden rounded-xl border bg-card md:block">
        <div
          className="grid gap-px bg-border"
          style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}
        >
          {days.map((d) => (
            <div key={`head-${d}`} className="flex items-center justify-between gap-2 bg-card px-3 py-2.5">
              <span className={cn('text-sm font-medium', now?.day === d ? 'text-foreground' : 'text-muted-foreground')}>
                {DAY_NAMES[d]}
              </span>
              {now?.day === d && (
                <StatusBadge tone="info" dot={false}>
                  Today
                </StatusBadge>
              )}
            </div>
          ))}
          {days.map((d) => (
            <ul key={`col-${d}`} className="divide-y bg-card">
              {(byDay.get(d) ?? []).map((slot) => (
                <li
                  key={slot.id}
                  className={cn('px-3 py-2.5', slot.id === currentSlotId && 'bg-accent/60')}
                >
                  <SlotCard slot={slot} current={slot.id === currentSlotId} showClass={showClass} />
                </li>
              ))}
            </ul>
          ))}
        </div>
      </div>
    </div>
  );
}

function SlotList({
  slots,
  currentSlotId,
  showClass,
  isToday,
}: {
  slots: StudentTimetableSlot[];
  currentSlotId: string | null;
  showClass: boolean;
  isToday?: boolean;
}) {
  if (slots.length === 0) {
    return <p className="px-4 py-8 text-center text-sm text-muted-foreground">No periods scheduled.</p>;
  }
  return (
    <ul className="divide-y">
      {slots.map((slot) => (
        <li
          key={slot.id}
          className={cn('px-4 py-3', slot.id === currentSlotId && isToday && 'bg-accent/60')}
        >
          <SlotCard slot={slot} current={slot.id === currentSlotId} showClass={showClass} />
        </li>
      ))}
    </ul>
  );
}

function SlotCard({
  slot,
  current,
  showClass,
}: {
  slot: StudentTimetableSlot;
  current: boolean;
  showClass: boolean;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs text-muted-foreground tabular">
          {slot.startTime}–{slot.endTime}
        </span>
        {current && (
          <StatusBadge tone="info" dot={false}>
            Now
          </StatusBadge>
        )}
      </div>
      <p className="mt-1 text-sm font-medium">{slot.Subject?.name ?? 'Class period'}</p>
      <div className="mt-0.5 space-y-0.5 text-xs text-muted-foreground">
        {slot.Teacher?.name && <p className="truncate">{slot.Teacher.name}</p>}
        {showClass && slot.Class?.name && <p className="truncate">{slot.Class.name}</p>}
        {slot.room && (
          <p className="flex items-center gap-1.5">
            <MapPin className="size-3" />
            {slot.room}
          </p>
        )}
      </div>
      {slot.meetingUrl && (
        <a
          href={slot.meetingUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-foreground underline-offset-4 outline-none hover:underline focus-visible:underline"
        >
          <Video className="size-3.5" />
          Join online
        </a>
      )}
    </div>
  );
}
