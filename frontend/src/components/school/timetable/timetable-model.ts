/**
 * Shapes GET /api/timetable?classId= returns, and the grid arithmetic the
 * week view needs.
 *
 * Slots are stored with `dayOfWeek` 0-6 (0 = Sunday) and "HH:mm" strings for
 * the times, which sort and compare correctly as plain strings. The backend
 * rejects overlapping slots for the same teacher or room with a 409, so the
 * UI never has to work out conflicts itself.
 */

export type TimetableSlot = {
  id: string;
  classId: string;
  subjectId: string | null;
  teacherId: string | null;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  room: string | null;
  meetingUrl: string | null;
  Subject: { id: string; name: string } | null;
  Teacher: { id: string; name: string } | null;
};

export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Monday first, as school weeks run here. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

/** Monday to Saturday always, and Sunday only when something is scheduled. */
export function weekDays(slots: TimetableSlot[]): number[] {
  const hasSunday = slots.some((slot) => slot.dayOfWeek === 0);
  return WEEK_ORDER.filter((day) => day !== 0 || hasSunday);
}

export type PeriodRow = { key: string; startTime: string; endTime: string };

export function periodKey(startTime: string, endTime: string): string {
  return `${startTime}-${endTime}`;
}

/** One row per distinct time range in the week, earliest first. */
export function periodRows(slots: TimetableSlot[]): PeriodRow[] {
  const rows = new Map<string, PeriodRow>();
  for (const slot of slots) {
    const key = periodKey(slot.startTime, slot.endTime);
    if (!rows.has(key)) rows.set(key, { key, startTime: slot.startTime, endTime: slot.endTime });
  }
  return [...rows.values()].sort(
    (a, b) => a.startTime.localeCompare(b.startTime) || a.endTime.localeCompare(b.endTime)
  );
}

/** Slots in one cell of the grid. Normally one, but the API allows more. */
export function slotsAt(slots: TimetableSlot[], day: number, key: string): TimetableSlot[] {
  return slots.filter((slot) => slot.dayOfWeek === day && periodKey(slot.startTime, slot.endTime) === key);
}

export function slotsOnDay(slots: TimetableSlot[], day: number): TimetableSlot[] {
  return slots
    .filter((slot) => slot.dayOfWeek === day)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
}

/** "09:00 – 09:45". Times are already strings, so no locale is involved. */
export function timeRange(startTime: string, endTime: string): string {
  return `${startTime} – ${endTime}`;
}

/** Minutes between two "HH:mm" strings, or null if either is unreadable. */
export function durationMinutes(startTime: string, endTime: string): number | null {
  const start = toMinutes(startTime);
  const end = toMinutes(endTime);
  if (start === null || end === null) return null;
  return end - start;
}

function toMinutes(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function slotLabel(slot: TimetableSlot): string {
  return slot.Subject?.name ?? 'Class session';
}
