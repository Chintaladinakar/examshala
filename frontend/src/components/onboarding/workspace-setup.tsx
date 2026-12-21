'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Check, Lock, Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { FormAlert } from '@/components/auth/auth-ui';
import { PageHeader } from '@/components/app/page-header';
import { DetailList, Panel } from '@/components/app/panel';
import { CredentialReveal } from '@/components/app/credential-reveal';
import { EmptyState, ErrorState } from '@/components/app/states';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { useResource } from '@/hooks/use-resource';
import { api } from '@/lib/api';
import { getDashboardPathForRole } from '@/lib/auth';
import { logDeveloperError, serverErrorMessage } from '@/lib/error-handler';
import { pluralize } from '@/lib/format';
import { StepRail } from './step-rail';
import { useOnboardingSession } from './onboarding-frame';

type Named = { id: string; name: string };

type Settings = {
  workspace: { id: string; name: string; institutionType?: string | null };
  academicSettings: { academicYear: string | null; term: string | null; semester: string | null };
  classes: Named[];
  subjects: Named[];
};

type Invited = { name: string; email: string; password?: string; delivery: 'email' | 'manual' };

const INSTITUTION_TYPES = ['Tuition Center', 'School', 'Coaching Institute', 'College', 'Training Center'];
const TERMS = ['Term 1', 'Term 2', 'Term 3'];
const STEPS = ['Workspace', 'Classes and subjects', 'Teachers'];

function academicYears(current: string | null): string[] {
  const year = new Date().getFullYear();
  const years = [year - 1, year, year + 1].map((y) => `${y}-${String(y + 1).slice(2)}`);
  return current && !years.includes(current) ? [current, ...years] : years;
}

function looksLikeEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

/**
 * First-run setup for a principal whose workspace has just been approved:
 * name the institution and its academic year, create the first classes and
 * subjects, invite the first teachers. Every step after the first can be
 * skipped — the same screens exist inside the app.
 */
export function WorkspaceSetup() {
  const router = useRouter();
  const session = useOnboardingSession();
  const isPrincipal = session.role === 'principal';

  // Prefills what the workspace already has; skipped for anyone who may not read it.
  const { data, error, loading, reload } = useResource<Settings>(isPrincipal ? '/api/principal/settings' : null);

  const [step, setStep] = React.useState(1);
  const [done, setDone] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [stepError, setStepError] = React.useState<string | null>(null);

  // Step 1
  const [name, setName] = React.useState('');
  const [institutionType, setInstitutionType] = React.useState(INSTITUTION_TYPES[0]);
  const [academicYear, setAcademicYear] = React.useState('');
  const [term, setTerm] = React.useState(TERMS[0]);
  const [nameError, setNameError] = React.useState<string | null>(null);

  // Step 2
  const [existingClasses, setExistingClasses] = React.useState<Named[]>([]);
  const [existingSubjects, setExistingSubjects] = React.useState<Named[]>([]);
  const [pendingClasses, setPendingClasses] = React.useState<string[]>([]);
  const [pendingSubjects, setPendingSubjects] = React.useState<string[]>([]);
  const [classDraft, setClassDraft] = React.useState('');
  const [subjectDraft, setSubjectDraft] = React.useState('');

  // Step 3
  const [pendingTeachers, setPendingTeachers] = React.useState<{ name: string; email: string }[]>([]);
  const [teacherName, setTeacherName] = React.useState('');
  const [teacherEmail, setTeacherEmail] = React.useState('');
  const [teacherDraftError, setTeacherDraftError] = React.useState<string | null>(null);
  const [invited, setInvited] = React.useState<Invited[]>([]);

  const [rowErrors, setRowErrors] = React.useState<Record<string, string>>({});

  const seeded = React.useRef(false);
  React.useEffect(() => {
    if (!data || seeded.current) return;
    seeded.current = true;
    setName(data.workspace?.name ?? '');
    if (data.workspace?.institutionType) setInstitutionType(data.workspace.institutionType);
    setAcademicYear(data.academicSettings?.academicYear ?? academicYears(null)[1]);
    if (data.academicSettings?.term) setTerm(data.academicSettings.term);
    setExistingClasses(data.classes ?? []);
    setExistingSubjects(data.subjects ?? []);
  }, [data]);

  if (!isPrincipal) {
    return (
      <>
        <PageHeader title="Workspace setup" />
        <Panel>
          <EmptyState
            icon={Lock}
            title="Only the principal sets up a workspace"
            description="Setup covers the institution profile, its classes and its first teachers, so it is the workspace owner's to do. Ask your principal to finish it."
            action={
              <Button asChild variant="outline">
                <Link href={getDashboardPathForRole(session.role)}>Go to your dashboard</Link>
              </Button>
            }
          />
        </Panel>
      </>
    );
  }

  function addPending(kind: 'class' | 'subject') {
    const draft = (kind === 'class' ? classDraft : subjectDraft).trim();
    if (!draft) return;
    const list = kind === 'class' ? pendingClasses : pendingSubjects;
    const existing = kind === 'class' ? existingClasses : existingSubjects;
    const clash =
      list.some((n) => n.toLowerCase() === draft.toLowerCase()) ||
      existing.some((n) => n.name.toLowerCase() === draft.toLowerCase());
    if (clash) {
      setStepError(`${draft} is already on the list.`);
      return;
    }
    setStepError(null);
    if (kind === 'class') {
      setPendingClasses((prev) => [...prev, draft]);
      setClassDraft('');
    } else {
      setPendingSubjects((prev) => [...prev, draft]);
      setSubjectDraft('');
    }
  }

  function addTeacher() {
    const fullName = teacherName.trim();
    const email = teacherEmail.trim().toLowerCase();
    if (!fullName || !email) {
      setTeacherDraftError('Enter both a name and an email address.');
      return;
    }
    if (!looksLikeEmail(email)) {
      setTeacherDraftError('Enter a valid email address.');
      return;
    }
    if (pendingTeachers.some((t) => t.email === email) || invited.some((t) => t.email === email)) {
      setTeacherDraftError('That email is already on the list.');
      return;
    }
    setTeacherDraftError(null);
    setPendingTeachers((prev) => [...prev, { name: fullName, email }]);
    setTeacherName('');
    setTeacherEmail('');
  }

  async function saveWorkspace() {
    if (!name.trim()) {
      setNameError('Enter a name for the workspace.');
      return;
    }
    setNameError(null);
    setStepError(null);
    setSaving(true);
    try {
      // The backend controller takes the profile and the academic year together
      // (PATCH /api/school/settings/workspace, school.controller.updateWorkspaceProfile).
      await api('/api/proxy/api/school/settings/workspace', {
        method: 'PATCH',
        body: {
          workspaceName: name.trim(),
          institutionType,
          academicYear,
          term,
        },
      });
      toast.success('Workspace saved');
      setStep(2);
    } catch (err) {
      logDeveloperError(err, { action: 'update', feature: 'workspace-setup-profile' });
      setStepError(serverErrorMessage(err, 'update'));
    } finally {
      setSaving(false);
    }
  }

  async function createStructure() {
    if (pendingClasses.length === 0 && pendingSubjects.length === 0) {
      setStep(3);
      return;
    }
    setStepError(null);
    setSaving(true);
    const failures: Record<string, string> = {};
    const createdClasses: Named[] = [];
    const createdSubjects: Named[] = [];

    for (const entry of pendingClasses) {
      try {
        const created = await api.post<Named>('/api/principal/settings', { entityType: 'class', name: entry });
        createdClasses.push({ id: created?.id ?? entry, name: created?.name ?? entry });
      } catch (err) {
        logDeveloperError(err, { action: 'create', feature: 'workspace-setup-class' });
        failures[`class:${entry}`] = serverErrorMessage(err, 'create');
      }
    }
    for (const entry of pendingSubjects) {
      try {
        const created = await api.post<Named>('/api/principal/settings', { entityType: 'subject', name: entry });
        createdSubjects.push({ id: created?.id ?? entry, name: created?.name ?? entry });
      } catch (err) {
        logDeveloperError(err, { action: 'create', feature: 'workspace-setup-subject' });
        failures[`subject:${entry}`] = serverErrorMessage(err, 'create');
      }
    }

    setExistingClasses((prev) => [...prev, ...createdClasses]);
    setExistingSubjects((prev) => [...prev, ...createdSubjects]);
    setPendingClasses((prev) => prev.filter((n) => failures[`class:${n}`]));
    setPendingSubjects((prev) => prev.filter((n) => failures[`subject:${n}`]));
    setRowErrors(failures);
    setSaving(false);

    const madeSomething = createdClasses.length + createdSubjects.length;
    if (madeSomething > 0) toast.success(`Added ${madeSomething} ${pluralize(madeSomething, 'item')}`);
    if (Object.keys(failures).length === 0) setStep(3);
    else setStepError('Some entries could not be added. Fix or remove them, or skip this step.');
  }

  async function inviteTeachers() {
    if (pendingTeachers.length === 0) {
      setDone(true);
      return;
    }
    setStepError(null);
    setSaving(true);
    const failures: Record<string, string> = {};
    const added: Invited[] = [];

    for (const teacher of pendingTeachers) {
      try {
        const created = await api.post<{
          name?: string;
          email?: string;
          generatedPassword?: string;
          credentialDelivery?: 'email' | 'manual';
        }>('/api/principal/teachers', { name: teacher.name, email: teacher.email });
        added.push({
          name: created?.name ?? teacher.name,
          email: created?.email ?? teacher.email,
          password: created?.generatedPassword,
          delivery: created?.credentialDelivery === 'email' ? 'email' : 'manual',
        });
      } catch (err) {
        logDeveloperError(err, { action: 'create', feature: 'workspace-setup-teacher' });
        failures[`teacher:${teacher.email}`] = serverErrorMessage(err, 'create');
      }
    }

    setInvited((prev) => [...prev, ...added]);
    setPendingTeachers((prev) => prev.filter((t) => failures[`teacher:${t.email}`]));
    setRowErrors(failures);
    setSaving(false);

    if (added.length > 0) toast.success(`Added ${added.length} ${pluralize(added.length, 'teacher')}`);
    if (Object.keys(failures).length === 0) setDone(true);
    else setStepError('Some teachers could not be added. Fix or remove them, or finish without them.');
  }

  if (loading) {
    return (
      <>
        <PageHeader title="Set up your workspace" />
        <Panel>
          <div className="space-y-4" aria-busy="true" aria-label="Loading">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        </Panel>
      </>
    );
  }

  if (error) {
    return (
      <>
        <PageHeader title="Set up your workspace" />
        <Panel>
          <ErrorState error={error} title="We couldn’t open your workspace settings" onRetry={() => void reload()} />
        </Panel>
      </>
    );
  }

  if (done) {
    return (
      <>
        <PageHeader
          title="Your workspace is ready"
          description="You can change any of this later in settings. Everything else lives in the dashboard."
        />
        <div className="space-y-6">
          <Panel>
            <DetailList
              items={[
                { label: 'Workspace', value: name },
                { label: 'Academic year', value: `${academicYear} · ${term}` },
                {
                  label: 'Classes',
                  value: existingClasses.length
                    ? existingClasses.map((c) => c.name).join(', ')
                    : 'None yet — add them from Classes',
                },
                {
                  label: 'Subjects',
                  value: existingSubjects.length
                    ? existingSubjects.map((s) => s.name).join(', ')
                    : 'None yet — add them from Settings',
                },
                {
                  label: 'Teachers',
                  value: invited.length
                    ? `${invited.length} ${pluralize(invited.length, 'teacher')} added`
                    : 'None yet — add them from Teachers',
                },
              ]}
            />
          </Panel>

          {invited.some((t) => t.password) && (
            <Panel
              title="Sign-in details to pass on"
              description="Shown once. Teachers set their own password the first time they sign in."
            >
              <div className="space-y-5">
                {invited
                  .filter((t) => t.password)
                  .map((t) => (
                    <div key={t.email} className="space-y-2">
                      <p className="text-sm font-medium">{t.name}</p>
                      <CredentialReveal email={t.email} password={t.password!} />
                    </div>
                  ))}
              </div>
            </Panel>
          )}

          {invited.some((t) => !t.password) && (
            <p className="text-sm text-muted-foreground">
              {invited.filter((t) => !t.password).length === invited.length
                ? 'Invitations were emailed to the teachers you added.'
                : 'The rest were emailed their invitation.'}
            </p>
          )}

          <Button size="lg" className="h-10 w-full" onClick={() => router.push('/principledashboard')}>
            Go to your dashboard
            <ArrowRight />
          </Button>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Set up your workspace"
        description="Three short steps. You can skip the last two and do them later from the dashboard."
      />

      <StepRail current={step} total={STEPS.length} label={STEPS[step - 1]} className="mb-6" />

      {stepError && <FormAlert>{stepError}</FormAlert>}

      <Panel>
        {step === 1 && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void saveWorkspace();
            }}
          >
            <FieldGroup>
              <Field data-invalid={!!nameError}>
                <FieldLabel htmlFor="workspaceName">Institution name</FieldLabel>
                <Input
                  id="workspaceName"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setNameError(null);
                  }}
                  aria-invalid={!!nameError}
                  className="h-10"
                />
                <FieldDescription>Students and teachers see this name everywhere in the product.</FieldDescription>
                {nameError && <FieldError>{nameError}</FieldError>}
              </Field>

              <Field>
                <FieldLabel htmlFor="setupType">Type</FieldLabel>
                <NativeSelect
                  id="setupType"
                  value={institutionType}
                  onChange={(e) => setInstitutionType(e.target.value)}
                  className="w-full [&_select]:h-10"
                >
                  {INSTITUTION_TYPES.map((t) => (
                    <NativeSelectOption key={t} value={t}>
                      {t}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Field>

              <div className="grid gap-5 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="academicYear">Academic year</FieldLabel>
                  <NativeSelect
                    id="academicYear"
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    className="w-full [&_select]:h-10"
                  >
                    {academicYears(academicYear || null).map((y) => (
                      <NativeSelectOption key={y} value={y}>
                        {y}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </Field>
                <Field>
                  <FieldLabel htmlFor="term">Current term</FieldLabel>
                  <NativeSelect
                    id="term"
                    value={term}
                    onChange={(e) => setTerm(e.target.value)}
                    className="w-full [&_select]:h-10"
                  >
                    {TERMS.map((t) => (
                      <NativeSelectOption key={t} value={t}>
                        {t}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </Field>
              </div>

              <Button type="submit" size="lg" className="h-10 w-full" disabled={saving}>
                {saving && <Spinner />}
                Save and continue
              </Button>
            </FieldGroup>
          </form>
        )}

        {step === 2 && (
          <div className="space-y-6">
            <NameList
              label="Classes"
              placeholder="Class 10 A"
              draft={classDraft}
              onDraft={setClassDraft}
              onAdd={() => addPending('class')}
              pending={pendingClasses}
              existing={existingClasses}
              errors={rowErrors}
              prefix="class"
              onRemove={(entry) => setPendingClasses((prev) => prev.filter((n) => n !== entry))}
              disabled={saving}
            />
            <NameList
              label="Subjects"
              placeholder="Mathematics"
              draft={subjectDraft}
              onDraft={setSubjectDraft}
              onAdd={() => addPending('subject')}
              pending={pendingSubjects}
              existing={existingSubjects}
              errors={rowErrors}
              prefix="subject"
              onRemove={(entry) => setPendingSubjects((prev) => prev.filter((n) => n !== entry))}
              disabled={saving}
            />

            <div className="flex items-center gap-2 border-t pt-5">
              <Button type="button" variant="outline" size="lg" onClick={() => setStep(1)} disabled={saving}>
                Back
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="lg"
                onClick={() => {
                  setStepError(null);
                  setRowErrors({});
                  setStep(3);
                }}
                disabled={saving}
              >
                Skip
              </Button>
              <Button type="button" size="lg" className="h-10 flex-1" onClick={() => void createStructure()} disabled={saving}>
                {saving && <Spinner />}
                {pendingClasses.length + pendingSubjects.length > 0 ? 'Add and continue' : 'Continue'}
              </Button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-6">
            <FieldGroup>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="teacherName">Teacher’s name</FieldLabel>
                  <Input
                    id="teacherName"
                    value={teacherName}
                    onChange={(e) => {
                      setTeacherName(e.target.value);
                      setTeacherDraftError(null);
                    }}
                    placeholder="Anita Rao"
                    className="h-10"
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="teacherEmail">Email</FieldLabel>
                  <Input
                    id="teacherEmail"
                    type="email"
                    inputMode="email"
                    value={teacherEmail}
                    onChange={(e) => {
                      setTeacherEmail(e.target.value);
                      setTeacherDraftError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addTeacher();
                      }
                    }}
                    placeholder="anita@school.edu"
                    className="h-10"
                  />
                </Field>
              </div>
              {teacherDraftError && <FieldError>{teacherDraftError}</FieldError>}
              <Button type="button" variant="outline" onClick={addTeacher} disabled={saving}>
                <Plus />
                Add to the list
              </Button>
            </FieldGroup>

            {pendingTeachers.length === 0 && invited.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No teachers yet. They get an account with a temporary password, or you pass the details on yourself.
              </p>
            ) : (
              <ul className="divide-y rounded-lg bg-muted/30">
                {pendingTeachers.map((teacher) => {
                  const rowError = rowErrors[`teacher:${teacher.email}`];
                  return (
                    <li key={teacher.email} className="flex items-start justify-between gap-3 px-3 py-2.5">
                      <span className="min-w-0">
                        <span className="block truncate text-sm">{teacher.name}</span>
                        <span className="block truncate text-xs text-muted-foreground">{teacher.email}</span>
                        {rowError && <span className="mt-1 block text-xs text-destructive">{rowError}</span>}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remove ${teacher.name}`}
                        onClick={() => setPendingTeachers((prev) => prev.filter((t) => t.email !== teacher.email))}
                        disabled={saving}
                      >
                        <X />
                      </Button>
                    </li>
                  );
                })}
                {invited.map((teacher) => (
                  <li key={teacher.email} className="flex items-center justify-between gap-3 px-3 py-2.5">
                    <span className="min-w-0">
                      <span className="block truncate text-sm">{teacher.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">{teacher.email}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5 text-xs text-success">
                      <Check className="size-3.5" />
                      Added
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex items-center gap-2 border-t pt-5">
              <Button type="button" variant="outline" size="lg" onClick={() => setStep(2)} disabled={saving}>
                Back
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="lg"
                onClick={() => {
                  setStepError(null);
                  setRowErrors({});
                  setDone(true);
                }}
                disabled={saving}
              >
                {pendingTeachers.length > 0 ? 'Finish without them' : 'Skip'}
              </Button>
              <Button type="button" size="lg" className="h-10 flex-1" onClick={() => void inviteTeachers()} disabled={saving}>
                {saving && <Spinner />}
                {pendingTeachers.length > 0 ? 'Add teachers and finish' : 'Finish'}
              </Button>
            </div>
          </div>
        )}
      </Panel>
    </>
  );
}

function NameList({
  label,
  placeholder,
  draft,
  onDraft,
  onAdd,
  pending,
  existing,
  errors,
  prefix,
  onRemove,
  disabled,
}: {
  label: string;
  placeholder: string;
  draft: string;
  onDraft: (value: string) => void;
  onAdd: () => void;
  pending: string[];
  existing: Named[];
  errors: Record<string, string>;
  prefix: 'class' | 'subject';
  onRemove: (entry: string) => void;
  disabled: boolean;
}) {
  const inputId = `${prefix}-draft`;
  return (
    <div className="space-y-3">
      <Field>
        <FieldLabel htmlFor={inputId}>{label}</FieldLabel>
        <div className="flex gap-2">
          <Input
            id={inputId}
            value={draft}
            onChange={(e) => onDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                onAdd();
              }
            }}
            placeholder={placeholder}
            className="h-10"
            disabled={disabled}
          />
          <Button type="button" variant="outline" size="lg" className="h-10" onClick={onAdd} disabled={disabled}>
            <Plus />
            Add
          </Button>
        </div>
      </Field>

      {existing.length + pending.length > 0 && (
        <ul className="divide-y rounded-lg bg-muted/30">
          {existing.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 px-3 py-2">
              <span className="min-w-0 truncate text-sm">{item.name}</span>
              <span className="flex shrink-0 items-center gap-1.5 text-xs text-success">
                <Check className="size-3.5" />
                Added
              </span>
            </li>
          ))}
          {pending.map((entry) => {
            const rowError = errors[`${prefix}:${entry}`];
            return (
              <li key={entry} className="flex items-start justify-between gap-3 px-3 py-2">
                <span className="min-w-0">
                  <span className="block truncate text-sm">{entry}</span>
                  {rowError && <span className="mt-0.5 block text-xs text-destructive">{rowError}</span>}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove ${entry}`}
                  onClick={() => onRemove(entry)}
                  disabled={disabled}
                >
                  <X />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
