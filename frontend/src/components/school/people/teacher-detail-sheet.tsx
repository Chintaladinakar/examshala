'use client';

import * as React from 'react';
import { Pencil, Sliders } from 'lucide-react';
import { toast } from 'sonner';
import { DetailList } from '@/components/app/panel';
import { StatusBadge } from '@/components/app/status-badge';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Spinner } from '@/components/ui/spinner';
import { api } from '@/lib/api';
import { formatNumber, pluralize } from '@/lib/format';
import { MultiSelectList, serverMessage, type Option } from '@/components/school/people/people-shared';

export type TeacherRow = {
  id: string;
  name: string;
  email: string;
  /** Recorded per workspace on `TeacherWorkspaceProfile`, not on the user account. */
  phone: string | null;
  qualification: string | null;
  experienceYears: number | null;
  isActive: boolean;
  status: string;
  subjects: Option[];
  classes: Option[];
  assignmentsCreated: number;
  examsCreated: number;
};

type Mode = 'view' | 'profile' | 'assignments';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2.5 border-t pt-4 first:border-t-0 first:pt-0">
      <h3 className="text-sm font-medium">{title}</h3>
      {children}
    </section>
  );
}

export function TeacherDetailSheet({
  teacher,
  initialMode = 'view',
  open,
  onOpenChange,
  classes,
  subjects,
  onSaved,
}: {
  teacher: TeacherRow | null;
  initialMode?: Mode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  classes: Option[];
  subjects: Option[];
  onSaved: (teacher: TeacherRow) => void;
}) {
  const [mode, setMode] = React.useState<Mode>(initialMode);
  const [saving, setSaving] = React.useState(false);
  const [profileError, setProfileError] = React.useState<string | null>(null);
  const [profile, setProfile] = React.useState({
    name: '',
    email: '',
    phone: '',
    qualification: '',
    experienceYears: '',
  });
  const [classIds, setClassIds] = React.useState<string[]>([]);
  const [subjectIds, setSubjectIds] = React.useState<string[]>([]);

  React.useEffect(() => {
    if (!open || !teacher) return;
    setMode(initialMode);
    setProfile({
      name: teacher.name,
      email: teacher.email,
      phone: teacher.phone ?? '',
      qualification: teacher.qualification ?? '',
      experienceYears: teacher.experienceYears === null ? '' : String(teacher.experienceYears),
    });
    setProfileError(null);
    setClassIds(teacher.classes.map((c) => c.id));
    setSubjectIds(teacher.subjects.map((s) => s.id));
  }, [open, teacher, initialMode]);

  async function saveProfile(e?: React.FormEvent) {
    e?.preventDefault();
    if (!teacher || saving) return;

    const years = profile.experienceYears.trim();
    if (years !== '' && (!/^\d+$/.test(years) || Number(years) > 70)) {
      setProfileError('Years of experience is a whole number between 0 and 70.');
      return;
    }
    setProfileError(null);
    setSaving(true);
    try {
      const updated = await api.patch<{
        id: string;
        name: string;
        email: string;
        phone: string | null;
        qualification: string | null;
        experienceYears: number | null;
      }>('/api/principal/teachers/update', {
        teacherId: teacher.id,
        action: 'update_profile',
        name: profile.name.trim(),
        email: profile.email.trim(),
        phone: profile.phone.trim(),
        qualification: profile.qualification.trim(),
        experienceYears: years === '' ? null : Number(years),
      });
      onSaved({
        ...teacher,
        name: updated.name,
        email: updated.email,
        phone: updated.phone,
        qualification: updated.qualification,
        experienceYears: updated.experienceYears,
      });
      setMode('view');
      toast.success('Teacher details saved');
    } catch (err) {
      toast.error(serverMessage(err, 'update'));
    } finally {
      setSaving(false);
    }
  }

  async function saveAssignments(e?: React.FormEvent) {
    e?.preventDefault();
    if (!teacher || saving) return;
    setSaving(true);
    try {
      const updated = await api.patch<{ id: string; classes: Option[]; subjects: Option[] }>(
        '/api/principal/teachers/update',
        {
          teacherId: teacher.id,
          action: 'assign_classes_subjects',
          classIds,
          subjectIds,
        }
      );
      onSaved({ ...teacher, classes: updated.classes ?? [], subjects: updated.subjects ?? [] });
      setMode('view');
      toast.success(`Assignments updated for ${teacher.name}`);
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
          <SheetTitle>{teacher?.name ?? 'Teacher'}</SheetTitle>
          <SheetDescription>
            {mode === 'assignments' ? 'Choose the subjects and classes they teach.' : teacher?.email}
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {!teacher ? null : mode === 'profile' ? (
            <form id="teacher-profile-form" onSubmit={saveProfile}>
              <FieldGroup className="gap-4">
                <Field>
                  <FieldLabel htmlFor="teacher-edit-name">Full name</FieldLabel>
                  <Input
                    id="teacher-edit-name"
                    required
                    autoFocus
                    value={profile.name}
                    onChange={(e) => setProfile((p) => ({ ...p, name: e.target.value }))}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="teacher-edit-email">Email</FieldLabel>
                  <Input
                    id="teacher-edit-email"
                    type="email"
                    required
                    value={profile.email}
                    onChange={(e) => setProfile((p) => ({ ...p, email: e.target.value }))}
                  />
                  <FieldDescription>They sign in with this address.</FieldDescription>
                </Field>
                <Field>
                  <FieldLabel htmlFor="teacher-edit-phone">Phone (optional)</FieldLabel>
                  <Input
                    id="teacher-edit-phone"
                    type="tel"
                    value={profile.phone}
                    onChange={(e) => setProfile((p) => ({ ...p, phone: e.target.value }))}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="teacher-edit-qualification">Qualification (optional)</FieldLabel>
                  <Input
                    id="teacher-edit-qualification"
                    value={profile.qualification}
                    onChange={(e) => setProfile((p) => ({ ...p, qualification: e.target.value }))}
                    placeholder="M.Sc Mathematics, B.Ed"
                  />
                </Field>
                <Field data-invalid={profileError ? true : undefined}>
                  <FieldLabel htmlFor="teacher-edit-experience">Years of experience (optional)</FieldLabel>
                  <Input
                    id="teacher-edit-experience"
                    type="number"
                    min={0}
                    max={70}
                    inputMode="numeric"
                    value={profile.experienceYears}
                    onChange={(e) => setProfile((p) => ({ ...p, experienceYears: e.target.value }))}
                  />
                  {profileError ? (
                    <FieldError>{profileError}</FieldError>
                  ) : (
                    <FieldDescription>Kept for this workspace only.</FieldDescription>
                  )}
                </Field>
              </FieldGroup>
            </form>
          ) : mode === 'assignments' ? (
            <form id="teacher-assign-form" onSubmit={saveAssignments} className="space-y-5">
              <MultiSelectList
                id="assign-subject"
                label="Subjects"
                items={subjects}
                selected={subjectIds}
                onChange={setSubjectIds}
                searchPlaceholder="Filter subjects"
                emptyText="No subjects yet. Add them under Subjects."
              />
              <MultiSelectList
                id="assign-class"
                label="Classes"
                items={classes}
                selected={classIds}
                onChange={setClassIds}
                searchPlaceholder="Filter classes"
                emptyText="No classes yet. Add them under Classes."
              />
            </form>
          ) : (
            <>
              <Section title="Profile">
                <DetailList
                  items={[
                    { label: 'Status', value: <StatusBadge status={teacher.isActive ? 'active' : 'inactive'} /> },
                    { label: 'Teacher ID', value: <span className="font-mono text-xs">{teacher.id}</span> },
                    { label: 'Email', value: teacher.email },
                    {
                      label: 'Phone',
                      value: teacher.phone ?? <span className="text-muted-foreground">Not recorded</span>,
                    },
                    {
                      label: 'Qualification',
                      value: teacher.qualification ?? <span className="text-muted-foreground">Not recorded</span>,
                    },
                    {
                      label: 'Experience',
                      value:
                        teacher.experienceYears === null ? (
                          <span className="text-muted-foreground">Not recorded</span>
                        ) : (
                          <span className="tabular">{pluralize(teacher.experienceYears, 'year')}</span>
                        ),
                    },
                  ]}
                />
              </Section>

              <Section title="Subjects">
                {teacher.subjects.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No subject assigned yet. Assign subjects so their timetable and question bank are scoped.
                  </p>
                ) : (
                  <ul className="flex flex-wrap gap-1.5">
                    {teacher.subjects.map((s) => (
                      <li key={s.id} className="rounded border px-2 py-0.5 text-xs">
                        {s.name}
                      </li>
                    ))}
                  </ul>
                )}
              </Section>

              <Section title="Classes">
                {teacher.classes.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No class assigned yet. A teacher only sees the classes they are assigned to.
                  </p>
                ) : (
                  <ul className="flex flex-wrap gap-1.5">
                    {teacher.classes.map((c) => (
                      <li key={c.id} className="rounded border px-2 py-0.5 text-xs">
                        {c.name}
                      </li>
                    ))}
                  </ul>
                )}
              </Section>

              <Section title="Created so far">
                <DetailList
                  items={[
                    { label: 'Assignments', value: <span className="tabular">{formatNumber(teacher.assignmentsCreated)}</span> },
                    { label: 'Exams', value: <span className="tabular">{formatNumber(teacher.examsCreated)}</span> },
                  ]}
                />
              </Section>
            </>
          )}
        </div>

        {teacher && (
          <SheetFooter className="flex-row justify-end border-t">
            {/*
              Every footer button is type="button" and saves through onClick.
              A submit button here would inherit the click that switched the
              sheet into edit mode — React reuses the same DOM node, so the
              browser would run the submit default action on it and save
              immediately.
            */}
            {mode === 'view' ? (
              <>
                <Button key="edit-details" type="button" variant="outline" onClick={() => setMode('profile')}>
                  <Pencil />
                  Edit details
                </Button>
                <Button key="edit-assignments" type="button" onClick={() => setMode('assignments')}>
                  <Sliders />
                  Edit assignments
                </Button>
              </>
            ) : (
              <>
                <Button
                  key="cancel"
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    // Drop the unsaved edits, so reopening the form starts from the
                    // record again rather than from the abandoned draft.
                    setProfile({
                      name: teacher.name,
                      email: teacher.email,
                      phone: teacher.phone ?? '',
                      qualification: teacher.qualification ?? '',
                      experienceYears: teacher.experienceYears === null ? '' : String(teacher.experienceYears),
                    });
                    setClassIds(teacher.classes.map((c) => c.id));
                    setSubjectIds(teacher.subjects.map((s) => s.id));
                    setProfileError(null);
                    setMode('view');
                  }}
                  disabled={saving}
                >
                  Cancel
                </Button>
                <Button
                  key="save"
                  type="button"
                  onClick={() => void (mode === 'profile' ? saveProfile() : saveAssignments())}
                  disabled={saving}
                >
                  {saving && <Spinner />}
                  {mode === 'profile'
                    ? 'Save details'
                    : `Save ${pluralize(subjectIds.length, 'subject')}, ${pluralize(classIds.length, 'class', 'classes')}`}
                </Button>
              </>
            )}
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}
