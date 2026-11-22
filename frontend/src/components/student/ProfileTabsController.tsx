'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Trash2, UserPlus, Users } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { DetailList, Panel } from '@/components/app/panel';
import { EmptyState } from '@/components/app/states';
import { StatusBadge } from '@/components/app/status-badge';
import { authErrorMessage } from '@/components/auth/auth-ui';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api } from '@/lib/api';
import { initialsFor } from '@/lib/client-auth';
import { getUserFriendlyErrorMessage, logDeveloperError } from '@/lib/error-handler';
import { formatDate, formatNumber } from '@/lib/format';
import type { StudentProfileDetails } from '@/lib/student/data';

export type StudentParentLink = {
  id: string;
  relation?: string | null;
  status: string;
  pendingParentEmail?: string | null;
  linkedAt?: string | null;
  Parent?: { id: string; name: string; email: string } | null;
};

const MAX_PARENTS = 3;

/** Photos are sent inline as data URLs, so they are resized before upload. */
const PHOTO_MAX_SOURCE_BYTES = 5 * 1024 * 1024;
const PHOTO_EDGE = 256;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/**
 * The backend fills these in when a student's workspace profile has no data
 * (backend/src/services/studentProfile.service.ts), so they are never shown.
 */
const PLACEHOLDERS = new Set(['R-101', '+1 234-567-8900', 'John Doe Sr.', '+1 987-654-3210']);

function real(value: string | null | undefined): string | null {
  const v = (value ?? '').trim();
  if (!v || PLACEHOLDERS.has(v)) return null;
  return v;
}

function orDash(value: string | null | undefined): React.ReactNode {
  const v = real(value);
  return v ?? <span className="text-muted-foreground">Not set</span>;
}

export default function ProfileTabsController({
  initialProfile,
  initialParents,
}: {
  initialProfile: StudentProfileDetails;
  initialParents: StudentParentLink[];
}) {
  return (
    <Tabs defaultValue="profile" className="gap-6">
      <TabsList>
        <TabsTrigger value="profile">Profile</TabsTrigger>
        <TabsTrigger value="parents">Parents</TabsTrigger>
      </TabsList>

      <TabsContent value="profile" className="space-y-6">
        <IdentityPanel profile={initialProfile} />
        <ContactPanel profile={initialProfile} />
        <AcademicPanel profile={initialProfile} />
      </TabsContent>

      <TabsContent value="parents">
        <ParentsTab parents={initialParents} />
      </TabsContent>
    </Tabs>
  );
}

/* -------------------------------------------------------------------------- */
/* Identity and photo                                                          */
/* -------------------------------------------------------------------------- */

async function resizeToDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, PHOTO_EDGE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();
  return canvas.toDataURL('image/jpeg', 0.82);
}

function IdentityPanel({ profile }: { profile: StudentProfileDetails }) {
  const router = useRouter();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = React.useState<string | null>(profile.profilePhoto || null);
  const [pending, setPending] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [removeOpen, setRemoveOpen] = React.useState(false);

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);

    if (!PHOTO_TYPES.includes(file.type)) {
      setError('Choose a JPG, PNG or WebP image.');
      return;
    }
    if (file.size > PHOTO_MAX_SOURCE_BYTES) {
      setError('That image is over 5 MB. Choose a smaller one.');
      return;
    }
    try {
      setPending(await resizeToDataUrl(file));
    } catch (err) {
      logDeveloperError(err, { action: 'update', feature: 'student_profile_photo_resize' });
      setError('That image couldn’t be read. Try a different file.');
    }
  }

  async function save(value: string) {
    setBusy(true);
    setError(null);
    try {
      await api.patch('/api/proxy/api/student/profile/photo', { profilePhoto: value });
      setPhoto(value || null);
      setPending(null);
      toast.success(value ? 'Photo updated' : 'Photo removed');
      router.refresh();
    } catch (err) {
      logDeveloperError(err, { action: 'update', feature: 'student_profile_photo' });
      setError(authErrorMessage(err, 'update'));
      throw err;
    } finally {
      setBusy(false);
    }
  }

  const shown = pending ?? photo;

  return (
    <Panel>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
        <Avatar className="size-20 rounded-xl">
          {shown && <AvatarImage src={shown} alt="" className="object-cover" />}
          <AvatarFallback className="rounded-xl text-lg">{initialsFor(profile.fullName, 'S')}</AvatarFallback>
        </Avatar>

        <div className="min-w-0 flex-1 space-y-3">
          <div>
            <h2 className="text-lg font-semibold tracking-[-0.02em]">{profile.fullName}</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Student · <span className="font-mono text-xs">{profile.studentId}</span>
            </p>
          </div>

          <p className="text-xs text-muted-foreground">
            JPG, PNG or WebP, up to 5 MB. It’s resized to {PHOTO_EDGE}px square before it’s saved.
          </p>

          {error && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={onPick}
              aria-label="Choose a profile photo"
            />
            <Button variant="outline" size="sm" onClick={() => inputRef.current?.click()} disabled={busy}>
              {shown ? 'Choose another' : 'Choose photo'}
            </Button>
            {pending && (
              <>
                <Button size="sm" onClick={() => void save(pending).catch(() => {})} disabled={busy}>
                  {busy && <Spinner />}
                  Save photo
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setPending(null)} disabled={busy}>
                  Cancel
                </Button>
              </>
            )}
            {!pending && photo && (
              <Button variant="ghost" size="sm" onClick={() => setRemoveOpen(true)} disabled={busy}>
                <Trash2 />
                Remove
              </Button>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={removeOpen}
        onOpenChange={setRemoveOpen}
        title="Remove your photo?"
        description="Your initials are shown instead. You can upload a new photo at any time."
        confirmLabel="Remove photo"
        destructive
        onConfirm={() => save('')}
      />
    </Panel>
  );
}

/* -------------------------------------------------------------------------- */
/* Contact details                                                             */
/* -------------------------------------------------------------------------- */

function ContactPanel({ profile }: { profile: StudentProfileDetails }) {
  const router = useRouter();
  const [editing, setEditing] = React.useState(false);
  const [fullName, setFullName] = React.useState(profile.fullName ?? '');
  const [email, setEmail] = React.useState(profile.email ?? '');
  const [mobileNumber, setMobileNumber] = React.useState(real(profile.mobileNumber) ?? '');
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  function cancel() {
    setFullName(profile.fullName ?? '');
    setEmail(profile.email ?? '');
    setMobileNumber(real(profile.mobileNumber) ?? '');
    setError(null);
    setEditing(false);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.patch('/api/proxy/api/student/profile', {
        fullName: fullName.trim(),
        email: email.trim(),
        mobileNumber: mobileNumber.trim(),
      });
      toast.success('Your details are saved');
      setEditing(false);
      router.refresh();
    } catch (err) {
      logDeveloperError(err, { action: 'update', feature: 'student_profile_info' });
      setError(authErrorMessage(err, 'update'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Panel
      title="Contact details"
      description="Your school uses these to reach you."
      action={
        !editing ? (
          <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
            Edit
          </Button>
        ) : undefined
      }
    >
      {editing ? (
        <form onSubmit={onSubmit} className="max-w-md">
          <FieldGroup className="gap-4">
            <Field>
              <FieldLabel htmlFor="profile-name">Full name</FieldLabel>
              <Input
                id="profile-name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                autoComplete="name"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="profile-email">Email</FieldLabel>
              <Input
                id="profile-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
              />
              <FieldDescription>You sign in with this address.</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="profile-mobile">Phone (optional)</FieldLabel>
              <Input
                id="profile-mobile"
                type="tel"
                value={mobileNumber}
                onChange={(e) => setMobileNumber(e.target.value)}
                autoComplete="tel"
                placeholder="+91 98765 43210"
              />
            </Field>
            {error && <FieldError>{error}</FieldError>}
            <div className="flex gap-2">
              <Button type="submit" disabled={saving}>
                {saving && <Spinner />}
                Save details
              </Button>
              <Button type="button" variant="ghost" onClick={cancel} disabled={saving}>
                Cancel
              </Button>
            </div>
          </FieldGroup>
        </form>
      ) : (
        <DetailList
          items={[
            { label: 'Full name', value: orDash(profile.fullName) },
            { label: 'Email', value: orDash(profile.email) },
            { label: 'Phone', value: orDash(profile.mobileNumber) },
          ]}
        />
      )}
    </Panel>
  );
}

/* -------------------------------------------------------------------------- */
/* Academic details                                                            */
/* -------------------------------------------------------------------------- */

function AcademicPanel({ profile }: { profile: StudentProfileDetails }) {
  return (
    <Panel title="At school" description="Your school keeps these up to date.">
      <DetailList
        items={[
          { label: 'Roll number', value: orDash(profile.rollNumber) },
          { label: 'Class', value: orDash(profile.className) },
          { label: 'Section', value: orDash(profile.section) },
          { label: 'Academic year', value: orDash(profile.academicYear) },
          { label: 'Parent or guardian', value: orDash(profile.parentName) },
          { label: 'Parent phone', value: orDash(profile.parentMobile) },
          { label: 'Exams attempted', value: <span className="tabular">{formatNumber(profile.totalAssessmentsAttempted ?? 0)}</span> },
        ]}
      />
    </Panel>
  );
}

/* -------------------------------------------------------------------------- */
/* Parents                                                                     */
/* -------------------------------------------------------------------------- */

function ParentsTab({ parents }: { parents: StudentParentLink[] }) {
  const router = useRouter();
  const [email, setEmail] = React.useState('');
  const [relation, setRelation] = React.useState('guardian');
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [toRemove, setToRemove] = React.useState<StudentParentLink | null>(null);

  const liveLinks = parents.filter((p) => p.status === 'active' || p.status === 'pending');
  const canAddMore = liveLinks.length < MAX_PARENTS;

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await api.post('/api/proxy/api/student/parents/link-request', { email: email.trim(), relation });
      setEmail('');
      toast.success('Request sent. Your school approves parent links.');
      router.refresh();
    } catch (err) {
      logDeveloperError(err, { action: 'create', feature: 'student_parent_link' });
      setError(authErrorMessage(err, 'create'));
    } finally {
      setSubmitting(false);
    }
  }

  async function requestRemoval(link: StudentParentLink) {
    try {
      await api.post('/api/proxy/api/student/parents/remove-request', { linkId: link.id });
      toast.success('Removal requested. Your school reviews it.');
      router.refresh();
    } catch (err) {
      logDeveloperError(err, { action: 'delete', feature: 'student_parent_remove' });
      toast.error(getUserFriendlyErrorMessage(err, { action: 'delete' }));
      throw err;
    }
  }

  return (
    <div className="space-y-6">
      <Panel
        title="Linked parents"
        description={`${liveLinks.length} of ${MAX_PARENTS} links used. Your school approves every link.`}
        flush
      >
        {parents.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No parents linked"
            description="Invite a parent or guardian below. Once your school approves, they can follow your attendance and results."
          />
        ) : (
          <ul className="divide-y">
            {parents.map((link) => {
              const name = link.Parent?.name ?? link.pendingParentEmail ?? 'Invited parent';
              const contact = link.Parent?.email ?? link.pendingParentEmail ?? '';
              return (
                <li key={link.id} className="flex flex-wrap items-center gap-3 px-4 py-3.5 md:px-5">
                  <Avatar className="size-8 rounded-md">
                    <AvatarFallback className="rounded-md text-[11px]">{initialsFor(name, 'P')}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="min-w-0 truncate text-sm font-medium">{name}</p>
                      <StatusBadge status={link.status} />
                    </div>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {[real(link.relation), contact].filter(Boolean).join(' · ')}
                      {link.linkedAt ? ` · linked ${formatDate(link.linkedAt)}` : ''}
                    </p>
                  </div>
                  {link.status !== 'removal_requested' && (
                    <Button variant="ghost" size="sm" onClick={() => setToRemove(link)}>
                      <Trash2 />
                      Request removal
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel title="Invite a parent" description="They get access once your school approves the request.">
        {canAddMore ? (
          <form onSubmit={invite} className="max-w-md">
            <FieldGroup className="gap-4">
              <Field>
                <FieldLabel htmlFor="parent-email">Parent’s email</FieldLabel>
                <Input
                  id="parent-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="parent@example.com"
                />
                <FieldDescription>Use the address they sign in with, or will sign up with.</FieldDescription>
              </Field>
              <Field>
                <FieldLabel htmlFor="parent-relation">Relation</FieldLabel>
                <Select value={relation} onValueChange={setRelation}>
                  <SelectTrigger id="parent-relation" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="father">Father</SelectItem>
                    <SelectItem value="mother">Mother</SelectItem>
                    <SelectItem value="guardian">Guardian</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              {error && <FieldError>{error}</FieldError>}
              <div>
                <Button type="submit" disabled={submitting}>
                  {submitting ? <Spinner /> : <UserPlus />}
                  Send request
                </Button>
              </div>
            </FieldGroup>
          </form>
        ) : (
          <p className="text-sm text-muted-foreground">
            You’ve used all {MAX_PARENTS} parent links. Request removal of one above before inviting someone else.
          </p>
        )}
      </Panel>

      <ConfirmDialog
        open={toRemove !== null}
        onOpenChange={(open) => !open && setToRemove(null)}
        title="Request removal of this link?"
        description="Your school reviews the request. Until they approve it, the parent keeps their access."
        confirmLabel="Request removal"
        destructive
        onConfirm={async () => {
          if (toRemove) await requestRemoval(toRemove);
        }}
      />
    </div>
  );
}
