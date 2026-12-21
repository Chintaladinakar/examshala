'use client';

import * as React from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { toast } from 'sonner';
import { Panel } from '@/components/app/panel';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { api } from '@/lib/api';
import { serverErrorMessage } from '@/lib/error-handler';
import { INSTITUTION_TYPES, trimmedOrNull, type PrincipalSettings, type WorkspaceProfile } from './settings-model';

/** The footer every editable panel shares: state of the draft, then actions. */
function SaveBar({
  dirty,
  saving,
  onDiscard,
  label = 'Save changes',
}: {
  dirty: boolean;
  saving: boolean;
  onDiscard: () => void;
  label?: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-xs text-muted-foreground" aria-live="polite">
        {dirty ? 'Unsaved changes' : 'Everything here is saved'}
      </p>
      <div className="flex items-center gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onDiscard} disabled={!dirty || saving}>
          Discard
        </Button>
        <Button type="submit" size="sm" disabled={!dirty || saving}>
          {saving && <Spinner />}
          {label}
        </Button>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Institution profile                                                         */
/* -------------------------------------------------------------------------- */

type ProfileDraft = {
  name: string;
  institutionType: string;
  address: string;
  contactNumber: string;
  contactEmail: string;
};

function profileFrom(workspace: WorkspaceProfile): ProfileDraft {
  return {
    name: workspace.name ?? '',
    institutionType: workspace.institutionType ?? '',
    address: workspace.address ?? '',
    contactNumber: workspace.contactNumber ?? '',
    contactEmail: workspace.contactEmail ?? '',
  };
}

const NO_TYPE = '__none__';

/**
 * Name, type, address and contact details of the institution. The name is the
 * one field the backend insists on, so it is sent with every save.
 */
export function InstitutionProfilePanel({
  workspace,
  onSaved,
}: {
  workspace: WorkspaceProfile;
  onSaved: (patch: Partial<WorkspaceProfile>, nameChanged: boolean) => void;
}) {
  const initial = React.useMemo(() => profileFrom(workspace), [workspace]);
  const [draft, setDraft] = React.useState<ProfileDraft>(initial);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => setDraft(initial), [initial]);

  const dirty = (Object.keys(initial) as (keyof ProfileDraft)[]).some((key) => draft[key] !== initial[key]);

  function set<K extends keyof ProfileDraft>(key: K, value: ProfileDraft[K]) {
    setDraft((prev) => ({ ...prev, [key]: value }));
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const name = draft.name.trim();
    if (!name) {
      toast.error('The institution needs a name.');
      return;
    }
    setSaving(true);
    try {
      await api.patch('/api/principal/settings', {
        action: 'update_workspace',
        workspaceName: name,
        institutionType: trimmedOrNull(draft.institutionType),
        address: trimmedOrNull(draft.address),
        contactNumber: trimmedOrNull(draft.contactNumber),
        contactEmail: trimmedOrNull(draft.contactEmail),
      });
      toast.success('Institution profile saved');
      onSaved(
        {
          name,
          institutionType: trimmedOrNull(draft.institutionType),
          address: trimmedOrNull(draft.address),
          contactNumber: trimmedOrNull(draft.contactNumber),
          contactEmail: trimmedOrNull(draft.contactEmail),
        },
        name !== initial.name
      );
    } catch (err) {
      toast.error(serverErrorMessage(err, 'update'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <Panel
        title="Institution profile"
        description="How this workspace is named and reached. Students and teachers see the name."
        footer={<SaveBar dirty={dirty} saving={saving} onDiscard={() => setDraft(initial)} label="Save profile" />}
      >
        <FieldGroup className="gap-4">
          <Field>
            <FieldLabel htmlFor="workspace-name">Institution name</FieldLabel>
            <Input
              id="workspace-name"
              required
              value={draft.name}
              onChange={(event) => set('name', event.target.value)}
              autoComplete="organization"
            />
          </Field>

          <div className="grid gap-4 md:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="workspace-type">Institution type</FieldLabel>
              <Select
                value={draft.institutionType === '' ? NO_TYPE : draft.institutionType}
                onValueChange={(value) => set('institutionType', value === NO_TYPE ? '' : value)}
              >
                <SelectTrigger id="workspace-type" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_TYPE}>Not set</SelectItem>
                  {INSTITUTION_TYPES.map((type) => (
                    <SelectItem key={type} value={type}>
                      {type}
                    </SelectItem>
                  ))}
                  {draft.institutionType !== '' &&
                    !INSTITUTION_TYPES.includes(draft.institutionType as (typeof INSTITUTION_TYPES)[number]) && (
                      <SelectItem value={draft.institutionType}>{draft.institutionType}</SelectItem>
                    )}
                </SelectContent>
              </Select>
            </Field>

            <Field>
              <FieldLabel htmlFor="workspace-phone">Contact number (optional)</FieldLabel>
              <Input
                id="workspace-phone"
                type="tel"
                value={draft.contactNumber}
                onChange={(event) => set('contactNumber', event.target.value)}
                placeholder="+91 20 2553 1100"
              />
            </Field>
          </div>

          <Field>
            <FieldLabel htmlFor="workspace-email">Contact email (optional)</FieldLabel>
            <Input
              id="workspace-email"
              type="email"
              value={draft.contactEmail}
              onChange={(event) => set('contactEmail', event.target.value)}
              placeholder="office@school.example.in"
            />
            <FieldDescription>Shown to people who ask to join this workspace.</FieldDescription>
          </Field>

          <Field>
            <FieldLabel htmlFor="workspace-address">Address (optional)</FieldLabel>
            <Input
              id="workspace-address"
              value={draft.address}
              onChange={(event) => set('address', event.target.value)}
              placeholder="Street, city and postcode"
            />
          </Field>
        </FieldGroup>
      </Panel>
    </form>
  );
}

/* -------------------------------------------------------------------------- */
/* Academic year                                                               */
/* -------------------------------------------------------------------------- */

type AcademicDraft = { academicYear: string; term: string; semester: string };

/**
 * The current academic year, term and semester. They are labels the workspace
 * keeps; nothing is derived from them, so they are plain text fields.
 */
export function AcademicYearPanel({
  settings,
  workspaceName,
  onSaved,
}: {
  settings: PrincipalSettings['academicSettings'];
  workspaceName: string;
  onSaved: (patch: AcademicDraft) => void;
}) {
  const initial = React.useMemo<AcademicDraft>(
    () => ({
      academicYear: settings.academicYear ?? '',
      term: settings.term ?? '',
      semester: settings.semester ?? '',
    }),
    [settings]
  );
  const [draft, setDraft] = React.useState<AcademicDraft>(initial);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => setDraft(initial), [initial]);

  const dirty = (Object.keys(initial) as (keyof AcademicDraft)[]).some((key) => draft[key] !== initial[key]);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      await api.patch('/api/principal/settings', {
        action: 'update_workspace',
        // The backend requires a name on every workspace update.
        workspaceName,
        academicYear: trimmedOrNull(draft.academicYear),
        term: trimmedOrNull(draft.term),
        semester: trimmedOrNull(draft.semester),
      });
      toast.success('Academic year saved');
      onSaved(draft);
    } catch (err) {
      toast.error(serverErrorMessage(err, 'update'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <Panel
        title="Academic year"
        description="Shown on timetables, results and reports as the period they belong to."
        footer={<SaveBar dirty={dirty} saving={saving} onDiscard={() => setDraft(initial)} label="Save academic year" />}
      >
        <FieldGroup className="gap-4">
          <div className="grid gap-4 md:grid-cols-3">
            <Field>
              <FieldLabel htmlFor="academic-year">Academic year</FieldLabel>
              <Input
                id="academic-year"
                value={draft.academicYear}
                onChange={(event) => setDraft((prev) => ({ ...prev, academicYear: event.target.value }))}
                placeholder="2026-27"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="academic-term">Term (optional)</FieldLabel>
              <Input
                id="academic-term"
                value={draft.term}
                onChange={(event) => setDraft((prev) => ({ ...prev, term: event.target.value }))}
                placeholder="Term 2"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="academic-semester">Semester (optional)</FieldLabel>
              <Input
                id="academic-semester"
                value={draft.semester}
                onChange={(event) => setDraft((prev) => ({ ...prev, semester: event.target.value }))}
                placeholder="Semester 1"
              />
            </Field>
          </div>
        </FieldGroup>
      </Panel>
    </form>
  );
}

/* -------------------------------------------------------------------------- */
/* Appearance                                                                  */
/* -------------------------------------------------------------------------- */

/**
 * Theme choice for this browser. It is stored locally by next-themes, so it is
 * personal to the signed-in device and saves without a round trip.
 */
export function AppearancePanel() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => setMounted(true), []);

  return (
    <Panel title="Appearance" description="Applies to this browser only.">
      {mounted ? (
        <ToggleGroup
          type="single"
          variant="outline"
          value={theme === 'light' ? 'light' : 'dark'}
          onValueChange={(value) => {
            if (value) setTheme(value);
          }}
          aria-label="Theme"
        >
          <ToggleGroupItem value="dark" aria-label="Dark theme">
            <Moon />
            Dark
          </ToggleGroupItem>
          <ToggleGroupItem value="light" aria-label="Light theme">
            <Sun />
            Light
          </ToggleGroupItem>
        </ToggleGroup>
      ) : (
        <div className="flex h-8 items-center gap-2 text-xs text-muted-foreground">
          <Monitor className="size-3.5" />
          Loading theme
        </div>
      )}
    </Panel>
  );
}
