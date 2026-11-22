'use client';

import * as React from 'react';
import { toast } from 'sonner';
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
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { getUserFriendlyErrorMessage } from '@/lib/error-handler';

/** The event types the backend accepts (calendar.controller CUSTOM_EVENT_TYPES). */
export const EVENT_TYPES = ['holiday', 'meeting', 'ptm', 'workshop', 'sports', 'other'] as const;

export const EVENT_TYPE_LABEL: Record<string, string> = {
  holiday: 'Holiday',
  meeting: 'Meeting',
  ptm: 'Parent-teacher meeting',
  workshop: 'Workshop',
  sports: 'Sports',
  other: 'Other',
};

/** Adds a workspace calendar event. Principals only; the API enforces it too. */
export function EventDialog({
  open,
  onOpenChange,
  defaultDate,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** `YYYY-MM-DD` the grid has selected. */
  defaultDate: string;
  onCreated: () => void;
}) {
  const [title, setTitle] = React.useState('');
  const [eventType, setEventType] = React.useState<string>('holiday');
  const [startDate, setStartDate] = React.useState(defaultDate);
  const [endDate, setEndDate] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [rangeError, setRangeError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setTitle('');
    setEventType('holiday');
    setStartDate(defaultDate);
    setEndDate('');
    setDescription('');
    setRangeError(null);
  }, [open, defaultDate]);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (endDate && endDate < startDate) {
      setRangeError('The last day cannot be before the first day.');
      return;
    }
    setRangeError(null);
    setSubmitting(true);
    try {
      await api.post('/api/calendar', {
        title: title.trim(),
        description: description.trim() || undefined,
        eventType,
        startDate,
        endDate: endDate || undefined,
      });
      toast.success('Event added to the calendar');
      onCreated();
      onOpenChange(false);
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: 'create' }));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !submitting && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={onSubmit} className="space-y-5">
          <DialogHeader>
            <DialogTitle>Add an event</DialogTitle>
            <DialogDescription>Everyone in this workspace sees it on their calendar.</DialogDescription>
          </DialogHeader>

          <FieldGroup className="gap-4">
            <Field>
              <FieldLabel htmlFor="event-title">Title</FieldLabel>
              <Input
                id="event-title"
                required
                autoFocus
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Founder's day"
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="event-type">Type</FieldLabel>
              <Select value={eventType} onValueChange={setEventType}>
                <SelectTrigger id="event-type" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EVENT_TYPES.map((type) => (
                    <SelectItem key={type} value={type}>
                      {EVENT_TYPE_LABEL[type]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={rangeError ? true : undefined}>
                <FieldLabel htmlFor="event-start">First day</FieldLabel>
                <Input
                  id="event-start"
                  type="date"
                  required
                  value={startDate}
                  onChange={(event) => setStartDate(event.target.value)}
                />
              </Field>
              <Field data-invalid={rangeError ? true : undefined}>
                <FieldLabel htmlFor="event-end">Last day (optional)</FieldLabel>
                <Input
                  id="event-end"
                  type="date"
                  min={startDate || undefined}
                  value={endDate}
                  onChange={(event) => setEndDate(event.target.value)}
                />
                <FieldDescription>Leave empty for a single day.</FieldDescription>
              </Field>
            </div>
            {rangeError && <FieldError errors={[{ message: rangeError }]} />}

            <Field>
              <FieldLabel htmlFor="event-description">Description (optional)</FieldLabel>
              <Textarea
                id="event-description"
                rows={3}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="What should people know about this day?"
              />
            </Field>
          </FieldGroup>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Spinner />}
              Add event
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
