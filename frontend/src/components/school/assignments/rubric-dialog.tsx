'use client';

import * as React from 'react';
import { Plus, X } from 'lucide-react';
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
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { api } from '@/lib/api';
import { getUserFriendlyErrorMessage } from '@/lib/error-handler';
import { pluralize } from '@/lib/format';
import type { Rubric } from './types';

type Draft = { title: string; maxPoints: string };

/**
 * Builds the grading rubric for one assignment (`PUT /api/assignments/:id/rubric`).
 * The endpoint replaces the whole rubric, so the form always submits the full
 * criteria list.
 */
export function RubricDialog({
  open,
  onOpenChange,
  assignmentId,
  assignmentMarks,
  rubric,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  assignmentId: string;
  assignmentMarks?: number | null;
  rubric: Rubric | null;
  onSaved: (rubric: unknown) => void;
}) {
  const [title, setTitle] = React.useState('');
  const [criteria, setCriteria] = React.useState<Draft[]>([]);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setTitle(rubric?.title ?? '');
    setCriteria(
      rubric?.criteria.length
        ? rubric.criteria.map((c) => ({ title: c.title, maxPoints: String(c.maxPoints) }))
        : [{ title: '', maxPoints: '10' }]
    );
  }, [open, rubric]);

  const total = criteria.reduce((sum, c) => sum + (Number(c.maxPoints) || 0), 0);
  const scored = Boolean(rubric);

  function update(index: number, patch: Partial<Draft>) {
    setCriteria((prev) => prev.map((c, i) => (i === index ? { ...c, ...patch } : c)));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = criteria
      .map((c) => ({ title: c.title.trim(), maxPoints: Number(c.maxPoints) }))
      .filter((c) => c.title.length > 0);
    if (cleaned.length === 0) {
      toast.error('Add at least one criterion with a name.');
      return;
    }
    if (cleaned.some((c) => !Number.isFinite(c.maxPoints) || c.maxPoints <= 0)) {
      toast.error('Every criterion needs points above zero.');
      return;
    }
    setSubmitting(true);
    try {
      const saved = await api.put<Rubric>(`/api/assignments/${assignmentId}/rubric`, {
        title: title.trim(),
        criteria: cleaned,
      });
      toast.success('Rubric saved');
      onSaved(saved);
      onOpenChange(false);
    } catch (err) {
      toast.error(getUserFriendlyErrorMessage(err, { action: 'update' }));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !submitting && onOpenChange(next)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <form onSubmit={onSubmit} className="space-y-5">
          <DialogHeader>
            <DialogTitle>{scored ? 'Edit rubric' : 'Add a rubric'}</DialogTitle>
            <DialogDescription>
              Score each submission criterion by criterion. The points add up to the student&rsquo;s mark.
            </DialogDescription>
          </DialogHeader>

          <FieldGroup className="gap-4">
            <Field>
              <FieldLabel htmlFor="rubric-title">Rubric name</FieldLabel>
              <Input
                id="rubric-title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Lab report rubric"
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="rubric-criterion-0">Criteria</FieldLabel>
              <div className="space-y-2">
                {criteria.map((c, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <Input
                      id={`rubric-criterion-${i}`}
                      value={c.title}
                      onChange={(e) => update(i, { title: e.target.value })}
                      placeholder="Method and steps shown"
                      aria-label={`Criterion ${i + 1} name`}
                    />
                    <Input
                      type="number"
                      min={1}
                      inputMode="numeric"
                      value={c.maxPoints}
                      onChange={(e) => update(i, { maxPoints: e.target.value })}
                      className="w-20 shrink-0 tabular"
                      aria-label={`Criterion ${i + 1} points`}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="shrink-0"
                      aria-label={`Remove criterion ${i + 1}`}
                      disabled={criteria.length === 1}
                      onClick={() => setCriteria((prev) => prev.filter((_, idx) => idx !== i))}
                    >
                      <X />
                    </Button>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setCriteria((prev) => [...prev, { title: '', maxPoints: '10' }])}
                >
                  <Plus />
                  Add criterion
                </Button>
                <span className="text-xs text-muted-foreground tabular">
                  {pluralize(criteria.length, 'criterion', 'criteria')} · {total} points
                  {assignmentMarks != null && total !== assignmentMarks
                    ? ` · assignment is marked out of ${assignmentMarks}`
                    : ''}
                </span>
              </div>
              {scored && (
                <FieldDescription>
                  Saving replaces the rubric. Scores already entered against the old criteria are removed.
                </FieldDescription>
              )}
            </Field>
          </FieldGroup>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Spinner />}
              Save rubric
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
