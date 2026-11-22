'use client';

import * as React from 'react';
import { Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { Meter } from '@/components/app/meter';
import { DetailList } from '@/components/app/panel';
import { ErrorState } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { api } from '@/lib/api';
import { formatDate, formatPercent, formatScore, pluralize } from '@/lib/format';
import { serverMessage } from '@/components/school/people/people-shared';

export type StudentDetail = {
  id: string;
  name: string;
  email: string;
  username: string | null;
  isActive: boolean;
  status: string;
  createdAt: string;
  firstLogin: boolean;
  phone: string | null;
  class: { id: string; name: string } | null;
  attendance: { present: number; total: number; percent: number | null };
  parents: {
    id: string;
    relation: string;
    status: string;
    name: string | null;
    email: string | null;
    linkedAt: string | null;
  }[];
  results: {
    id: string;
    subject: string;
    score: number;
    totalMarks: number;
    percentage: number;
    grade: string;
    status: string;
    createdAt: string;
  }[];
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2.5 border-t pt-4 first:border-t-0 first:pt-0">
      <h3 className="text-sm font-medium">{title}</h3>
      {children}
    </section>
  );
}

export function StudentDetailSheet({
  studentId,
  studentName,
  open,
  onOpenChange,
  onSaved,
}: {
  studentId: string | null;
  /** Shown in the header until the full record arrives. */
  studentName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (student: { id: string; name: string; email: string }) => void;
}) {
  const [detail, setDetail] = React.useState<StudentDetail | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<unknown>(null);
  const [editing, setEditing] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [form, setForm] = React.useState({ name: '', email: '', phone: '' });

  const load = React.useCallback(async () => {
    if (!studentId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<StudentDetail>(`/api/principal/students/${encodeURIComponent(studentId)}`);
      setDetail(data);
      setForm({ name: data.name, email: data.email, phone: data.phone ?? '' });
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  React.useEffect(() => {
    if (open && studentId) {
      setEditing(false);
      void load();
    }
    if (!open) {
      setDetail(null);
      setError(null);
    }
  }, [open, studentId, load]);

  async function save(e?: React.FormEvent) {
    e?.preventDefault();
    if (!studentId || saving) return;
    setSaving(true);
    try {
      const updated = await api.patch<{ id: string; name: string; email: string; phone: string | null }>(
        '/api/principal/students/update',
        {
          studentId,
          action: 'update_profile',
          name: form.name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
        }
      );
      setDetail((prev) =>
        prev ? { ...prev, name: updated.name, email: updated.email, phone: updated.phone } : prev
      );
      onSaved({ id: updated.id, name: updated.name, email: updated.email });
      setEditing(false);
      toast.success('Student details saved');
    } catch (err) {
      toast.error(serverMessage(err, 'update'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 sm:max-w-md">
        <SheetHeader className="border-b px-4 py-4 pr-12">
          <SheetTitle>{detail?.name ?? studentName}</SheetTitle>
          <SheetDescription>{detail?.email ?? 'Student record'}</SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {loading ? (
            <div className="space-y-3" aria-busy="true" aria-label="Loading student">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="flex items-center justify-between gap-6">
                  <Skeleton className="h-3.5 w-24" />
                  <Skeleton className="h-3.5 w-32" />
                </div>
              ))}
            </div>
          ) : error ? (
            <ErrorState error={error} onRetry={() => void load()} />
          ) : detail ? (
            editing ? (
              <form id="student-edit-form" onSubmit={save}>
                <FieldGroup className="gap-4">
                  <Field>
                    <FieldLabel htmlFor="student-edit-name">Full name</FieldLabel>
                    <Input
                      id="student-edit-name"
                      required
                      autoFocus
                      value={form.name}
                      onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="student-edit-email">Email</FieldLabel>
                    <Input
                      id="student-edit-email"
                      type="email"
                      required
                      value={form.email}
                      onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                    />
                    <FieldDescription>They sign in with this address.</FieldDescription>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="student-edit-phone">Phone (optional)</FieldLabel>
                    <Input
                      id="student-edit-phone"
                      type="tel"
                      value={form.phone}
                      onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                    />
                  </Field>
                </FieldGroup>
              </form>
            ) : (
              <>
                <Section title="Profile">
                  <DetailList
                    items={[
                      { label: 'Status', value: <StatusBadge status={detail.isActive ? 'active' : 'inactive'} /> },
                      { label: 'Student ID', value: <span className="font-mono text-xs">{detail.id}</span> },
                      { label: 'Email', value: detail.email },
                      {
                        label: 'Phone',
                        value: detail.phone ?? <span className="text-muted-foreground">Not recorded</span>,
                      },
                      {
                        label: 'Class',
                        value: detail.class?.name ?? <span className="text-muted-foreground">Unassigned</span>,
                      },
                      { label: 'Added', value: formatDate(detail.createdAt) },
                      {
                        label: 'First sign-in',
                        value: detail.firstLogin ? (
                          <span className="text-muted-foreground">Not signed in yet</span>
                        ) : (
                          'Signed in'
                        ),
                      },
                    ]}
                  />
                </Section>

                <Section title="Attendance">
                  {detail.attendance.total === 0 ? (
                    <p className="text-sm text-muted-foreground">No attendance has been marked for this student yet.</p>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex items-baseline justify-between gap-4 text-sm">
                        <span className="text-muted-foreground">
                          Present {detail.attendance.present} of {pluralize(detail.attendance.total, 'day')}
                        </span>
                        <span className="font-medium tabular">{formatPercent(detail.attendance.percent, 0)}</span>
                      </div>
                      <Meter
                        value={detail.attendance.percent}
                        toneByValue={{ danger: 60, warning: 75 }}
                        label={`Attendance for ${detail.name}`}
                      />
                    </div>
                  )}
                </Section>

                <Section title="Parents">
                  {detail.parents.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      No parent is linked. Parents link themselves to a student from their own account.
                    </p>
                  ) : (
                    <ul className="divide-y text-sm">
                      {detail.parents.map((parent) => (
                        <li key={parent.id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                          <div className="min-w-0">
                            <p className="truncate font-medium">{parent.name ?? parent.email ?? 'Invited parent'}</p>
                            <p className="truncate text-xs text-muted-foreground">
                              {parent.relation}
                              {parent.name && parent.email ? ` · ${parent.email}` : ''}
                            </p>
                          </div>
                          <StatusBadge status={parent.status} />
                        </li>
                      ))}
                    </ul>
                  )}
                </Section>

                <Section title="Recent results">
                  {detail.results.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No published results yet.</p>
                  ) : (
                    <ul className="divide-y text-sm">
                      {detail.results.map((result) => (
                        <li key={result.id} className="space-y-1.5 py-2.5 first:pt-0 last:pb-0">
                          <div className="flex items-baseline justify-between gap-3">
                            <span className="min-w-0 truncate font-medium">{result.subject}</span>
                            <span className="shrink-0 tabular">{formatScore(result.score, result.totalMarks)}</span>
                          </div>
                          <Meter value={result.percentage} toneByValue={{ danger: 35, warning: 50 }} size="xs" />
                          <div className="flex items-baseline justify-between gap-3 text-xs text-muted-foreground">
                            <span>{formatDate(result.createdAt)}</span>
                            <span className="tabular">
                              {formatPercent(result.percentage, 0)}
                              {result.grade ? ` · ${result.grade}` : ''}
                            </span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </Section>
              </>
            )
          ) : null}
        </div>

        {detail && !error && (
          <SheetFooter className="flex-row justify-end border-t">
            {/*
              All footer buttons are type="button": a submit button would
              inherit the click that opened edit mode, because React reuses the
              DOM node, and save before anything was edited.
            */}
            {editing ? (
              <>
                <Button
                  key="cancel"
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setEditing(false);
                    setForm({ name: detail.name, email: detail.email, phone: detail.phone ?? '' });
                  }}
                  disabled={saving}
                >
                  Cancel
                </Button>
                <Button key="save" type="button" onClick={() => void save()} disabled={saving}>
                  {saving && <Spinner />}
                  Save details
                </Button>
              </>
            ) : (
              <Button key="edit" type="button" variant="outline" onClick={() => setEditing(true)}>
                <Pencil />
                Edit details
              </Button>
            )}
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}
