'use client';

import * as React from 'react';
import { AlertTriangle, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { api } from '@/lib/api';
import { AppError, serverErrorMessage } from '@/lib/error-handler';
import { DAY_NAMES, WEEK_ORDER, durationMinutes, type TimetableSlot } from './timetable-model';

export type SlotDraftDefaults = { dayOfWeek: number; startTime: string; endTime: string };

export type Option = { id: string; name: string };

const NONE = '__none__';

/**
 * Creates, edits or deletes one timetable slot.
 *
 * The server owns conflict detection: it answers 409 when the teacher or the
 * room is already busy, and that message is shown in the form rather than as a
 * toast, because it is about the values on screen.
 */
export function SlotDialog({
  open,
  onOpenChange,
  classId,
  className,
  subjects,
  teachers,
  slot,
  defaults,
  onSaved,
  onDeleted,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  classId: string;
  className: string;
  subjects: Option[];
  teachers: Option[];
  /** The slot being edited, or null when adding. */
  slot: TimetableSlot | null;
  defaults: SlotDraftDefaults;
  onSaved: () => void;
  onDeleted: (id: string) => void;
}) {
  const [dayOfWeek, setDayOfWeek] = React.useState(String(defaults.dayOfWeek));
  const [startTime, setStartTime] = React.useState(defaults.startTime);
  const [endTime, setEndTime] = React.useState(defaults.endTime);
  const [subjectId, setSubjectId] = React.useState(NONE);
  const [teacherId, setTeacherId] = React.useState(NONE);
  const [room, setRoom] = React.useState('');
  const [meetingUrl, setMeetingUrl] = React.useState('');
  const [timeError, setTimeError] = React.useState<string | null>(null);
  const [conflict, setConflict] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [confirmDelete, setConfirmDelete] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setDayOfWeek(String(slot?.dayOfWeek ?? defaults.dayOfWeek));
    setStartTime(slot?.startTime ?? defaults.startTime);
    setEndTime(slot?.endTime ?? defaults.endTime);
    setSubjectId(slot?.Subject?.id ?? NONE);
    setTeacherId(slot?.Teacher?.id ?? NONE);
    setRoom(slot?.room ?? '');
    setMeetingUrl(slot?.meetingUrl ?? '');
    setTimeError(null);
    setConflict(null);
  }, [open, slot, defaults]);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const minutes = durationMinutes(startTime, endTime);
    if (minutes === null) {
      setTimeError('Use the 24-hour clock, for example 09:00.');
      return;
    }
    if (minutes <= 0) {
      setTimeError('The slot has to end after it starts.');
      return;
    }
    setTimeError(null);
    setConflict(null);
    setSaving(true);

    const payload = {
      classId,
      subjectId: subjectId === NONE ? null : subjectId,
      teacherId: teacherId === NONE ? null : teacherId,
      dayOfWeek: Number(dayOfWeek),
      startTime,
      endTime,
      room: room.trim() || null,
      meetingUrl: meetingUrl.trim() || null,
    };

    try {
      if (slot) await api.patch(`/api/timetable/${encodeURIComponent(slot.id)}`, payload);
      else await api.post('/api/timetable', payload);
      toast.success(slot ? 'Slot updated' : 'Slot added');
      onSaved();
      onOpenChange(false);
    } catch (err) {
      if (err instanceof AppError && err.status === 409) setConflict(err.message);
      else toast.error(serverErrorMessage(err, slot ? 'update' : 'create'));
    } finally {
      setSaving(false);
    }
  }

  async function onDelete() {
    if (!slot) return;
    try {
      await api.delete(`/api/timetable/${encodeURIComponent(slot.id)}`);
      toast.success('Slot deleted');
      onDeleted(slot.id);
      onOpenChange(false);
    } catch (err) {
      toast.error(serverErrorMessage(err, 'delete'));
      throw err;
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
        <DialogContent className="sm:max-w-lg">
          <form onSubmit={onSubmit} className="space-y-5">
            <DialogHeader>
              <DialogTitle>{slot ? 'Edit slot' : 'Add a slot'}</DialogTitle>
              <DialogDescription>
                {className ? `On the timetable for ${className}.` : 'On this class timetable.'}
              </DialogDescription>
            </DialogHeader>

            {conflict && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm text-destructive"
              >
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <span>{conflict}</span>
              </div>
            )}

            <FieldGroup className="gap-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <Field>
                  <FieldLabel htmlFor="slot-day">Day</FieldLabel>
                  <Select value={dayOfWeek} onValueChange={setDayOfWeek}>
                    <SelectTrigger id="slot-day" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {WEEK_ORDER.map((day) => (
                        <SelectItem key={day} value={String(day)}>
                          {DAY_NAMES[day]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field data-invalid={timeError ? true : undefined}>
                  <FieldLabel htmlFor="slot-start">Starts</FieldLabel>
                  <Input
                    id="slot-start"
                    type="time"
                    required
                    value={startTime}
                    onChange={(event) => setStartTime(event.target.value)}
                  />
                </Field>
                <Field data-invalid={timeError ? true : undefined}>
                  <FieldLabel htmlFor="slot-end">Ends</FieldLabel>
                  <Input
                    id="slot-end"
                    type="time"
                    required
                    value={endTime}
                    onChange={(event) => setEndTime(event.target.value)}
                  />
                </Field>
              </div>
              {timeError && <FieldError errors={[{ message: timeError }]} />}

              <div className="grid gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="slot-subject">Subject (optional)</FieldLabel>
                  <Select value={subjectId} onValueChange={setSubjectId}>
                    <SelectTrigger id="slot-subject" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>No subject</SelectItem>
                      {subjects.map((subject) => (
                        <SelectItem key={subject.id} value={subject.id}>
                          {subject.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field>
                  <FieldLabel htmlFor="slot-teacher">Teacher (optional)</FieldLabel>
                  <Select value={teacherId} onValueChange={setTeacherId}>
                    <SelectTrigger id="slot-teacher" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>No teacher</SelectItem>
                      {teachers.map((teacher) => (
                        <SelectItem key={teacher.id} value={teacher.id}>
                          {teacher.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="slot-room">Room (optional)</FieldLabel>
                  <Input
                    id="slot-room"
                    value={room}
                    onChange={(event) => setRoom(event.target.value)}
                    placeholder="Room 204"
                  />
                  <FieldDescription>A room cannot hold two classes at once.</FieldDescription>
                </Field>
                <Field>
                  <FieldLabel htmlFor="slot-link">Meeting link (optional)</FieldLabel>
                  <Input
                    id="slot-link"
                    type="url"
                    value={meetingUrl}
                    onChange={(event) => setMeetingUrl(event.target.value)}
                    placeholder="https://"
                  />
                </Field>
              </div>
            </FieldGroup>

            <DialogFooter className="sm:justify-between">
              {slot ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => setConfirmDelete(true)}
                  disabled={saving}
                >
                  <Trash2 />
                  Delete slot
                </Button>
              ) : (
                <span className="hidden sm:block" />
              )}
              <div className="flex items-center gap-2">
                <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving && <Spinner />}
                  {slot ? 'Save slot' : 'Add slot'}
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete this slot?"
        description="It disappears from the class timetable straight away. Nothing else is affected."
        confirmLabel="Delete slot"
        destructive
        onConfirm={onDelete}
      />
    </>
  );
}
