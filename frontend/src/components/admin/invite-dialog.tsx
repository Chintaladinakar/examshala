'use client';

import * as React from 'react';
import { MailCheck } from 'lucide-react';
import { toast } from 'sonner';
import { CredentialReveal } from '@/components/app/credential-reveal';
import { INVITE_ROLE_OPTIONS, type PlatformRole } from '@/components/admin/roles';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { api } from '@/lib/api';
import { getUserFriendlyErrorMessage } from '@/lib/error-handler';

export type InviteWorkspace = { id: string; name: string };

type InviteResponse = {
  id: string;
  email: string;
  role: string;
  /** Returned only when the invitation email could not be sent. */
  password?: string;
  mailStatus?: 'sent' | 'skipped' | 'failed';
  mailError?: string;
};

type Result =
  | { kind: 'password'; email: string; password: string; mailStatus: 'skipped' | 'failed' }
  | { kind: 'emailed'; email: string }
  | null;

/**
 * Sends a platform invitation (POST /api/admin/invites). The backend creates the
 * invite, an inactive user in `INVITED` state, the workspace memberships, and
 * emails a temporary password — returning that password only when the mail could
 * not be sent, which is the one case the admin has to hand it over themselves.
 */
export function SendInviteDialog({
  open,
  onOpenChange,
  workspaces,
  onSent,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaces: InviteWorkspace[];
  onSent: () => void;
}) {
  const [email, setEmail] = React.useState('');
  const [role, setRole] = React.useState<PlatformRole>('teacher');
  const [workspaceIds, setWorkspaceIds] = React.useState<string[]>([]);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<Result>(null);

  function reset() {
    setEmail('');
    setRole('teacher');
    setWorkspaceIds([]);
    setError(null);
    setResult(null);
  }

  function close(next: boolean) {
    if (submitting) return;
    onOpenChange(next);
    if (!next) window.setTimeout(reset, 200);
  }

  function toggleWorkspace(id: string) {
    setWorkspaceIds((prev) => (prev.includes(id) ? prev.filter((w) => w !== id) : [...prev, id]));
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = email.trim();
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.post<InviteResponse>('/api/proxy/api/admin/invites', {
        email: trimmed,
        role,
        workspaceIds,
      });
      onSent();
      if (res?.password) {
        setResult({
          kind: 'password',
          email: trimmed,
          password: res.password,
          mailStatus: res.mailStatus === 'failed' ? 'failed' : 'skipped',
        });
      } else {
        setResult({ kind: 'emailed', email: trimmed });
      }
    } catch (err) {
      const message = getUserFriendlyErrorMessage(err, { action: 'create' });
      setError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-md">
        {result?.kind === 'password' ? (
          <>
            <DialogHeader>
              <DialogTitle>Invitation created</DialogTitle>
              <DialogDescription>
                {result.mailStatus === 'failed'
                  ? 'The invitation email could not be sent, so share these details yourself.'
                  : 'Email delivery is not configured on this server, so share these details yourself.'}
              </DialogDescription>
            </DialogHeader>
            <CredentialReveal email={result.email} password={result.password} />
            <DialogFooter>
              {/* Explicit type: this footer sits where the form's submit button was. */}
              <Button type="button" onClick={() => close(false)}>
                Done
              </Button>
            </DialogFooter>
          </>
        ) : result?.kind === 'emailed' ? (
          <>
            <DialogHeader>
              <div className="mb-2 flex size-10 items-center justify-center rounded-lg border">
                <MailCheck className="size-5" />
              </div>
              <DialogTitle>Invitation sent</DialogTitle>
              <DialogDescription>
                We emailed sign-in details to <span className="font-medium text-foreground">{result.email}</span>. They
                stay listed as invited until they sign in and set a password.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button type="button" onClick={() => close(false)}>
                Done
              </Button>
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={onSubmit} className="space-y-5">
            <DialogHeader>
              <DialogTitle>Invite someone to the platform</DialogTitle>
              <DialogDescription>
                They get an account in the role you choose and a temporary password to sign in with.
              </DialogDescription>
            </DialogHeader>

            <FieldGroup className="gap-4">
              <Field>
                <FieldLabel htmlFor="invite-email">Email</FieldLabel>
                <Input
                  id="invite-email"
                  type="email"
                  required
                  autoFocus
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@school.edu"
                />
                <FieldDescription>They must not already have an EDUsphere account.</FieldDescription>
              </Field>

              <Field>
                <FieldLabel htmlFor="invite-role">Role</FieldLabel>
                <Select value={role} onValueChange={(v) => setRole(v as PlatformRole)}>
                  <SelectTrigger id="invite-role" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {INVITE_ROLE_OPTIONS.map((r) => (
                      <SelectItem key={r.value} value={r.value}>
                        {r.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field>
                <FieldLabel>Workspaces (optional)</FieldLabel>
                {workspaces.length === 0 ? (
                  <p className="rounded-lg border px-3 py-2.5 text-sm text-muted-foreground">
                    No active workspaces yet. You can add them to one later.
                  </p>
                ) : (
                  <div className="max-h-44 overflow-y-auto rounded-lg border">
                    <ul className="divide-y">
                      {workspaces.map((w) => (
                        <li key={w.id}>
                          <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm hover:bg-accent/50">
                            <Checkbox
                              checked={workspaceIds.includes(w.id)}
                              onCheckedChange={() => toggleWorkspace(w.id)}
                              aria-label={`Add to ${w.name}`}
                            />
                            <span className="min-w-0 truncate">{w.name}</span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <FieldDescription>The first workspace selected becomes their default.</FieldDescription>
              </Field>
            </FieldGroup>

            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => close(false)} disabled={submitting}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting || email.trim() === ''}>
                {submitting && <Spinner />}
                Send invitation
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
