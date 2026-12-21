'use client';

import * as React from 'react';
import { MailCheck } from 'lucide-react';
import { toast } from 'sonner';
import { CredentialReveal } from '@/components/app/credential-reveal';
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api } from '@/lib/api';
import { serverMessage, type Option } from '@/components/school/people/people-shared';

const NONE = '__none__';

type Result =
  | { kind: 'password'; email: string; password: string }
  | { kind: 'emailed'; email: string }
  | null;

export function StudentAddDialog({
  open,
  onOpenChange,
  classes,
  onAdded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  classes: Option[];
  onAdded: () => void;
}) {
  const [mode, setMode] = React.useState<'create' | 'associate'>('create');
  const [name, setName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [uniqueId, setUniqueId] = React.useState('');
  const [classId, setClassId] = React.useState(NONE);
  const [submitting, setSubmitting] = React.useState(false);
  const [result, setResult] = React.useState<Result>(null);

  function reset() {
    setMode('create');
    setName('');
    setEmail('');
    setUniqueId('');
    setClassId(NONE);
    setResult(null);
  }

  function close(next: boolean) {
    if (submitting) return;
    onOpenChange(next);
    if (!next) window.setTimeout(reset, 200);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    const cls = classId === NONE ? undefined : classId;
    try {
      const payload =
        mode === 'associate'
          ? { mode: 'associate', uniqueId: uniqueId.trim(), classId: cls }
          : { mode: 'create', name: name.trim(), email: email.trim(), classId: cls };
      const res = await api.post<{ generatedPassword?: string; credentialDelivery?: string }>(
        '/api/principal/students',
        payload
      );
      onAdded();
      if (mode === 'create' && res?.generatedPassword) {
        setResult({ kind: 'password', email: email.trim(), password: res.generatedPassword });
      } else if (mode === 'create' && res?.credentialDelivery === 'email') {
        setResult({ kind: 'emailed', email: email.trim() });
      } else {
        toast.success(mode === 'associate' ? 'Student linked to this workspace' : 'Student added');
        close(false);
      }
    } catch (err) {
      toast.error(serverMessage(err, 'create'));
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
              <DialogTitle>Student added</DialogTitle>
              <DialogDescription>Give these sign-in details to the student.</DialogDescription>
            </DialogHeader>
            <CredentialReveal email={result.email} password={result.password} />
            <DialogFooter>
              <Button onClick={() => close(false)}>Done</Button>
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
                We emailed a sign-in link and temporary password to{' '}
                <span className="font-medium text-foreground">{result.email}</span>.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button onClick={() => close(false)}>Done</Button>
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={onSubmit} className="space-y-5">
            <DialogHeader>
              <DialogTitle>Add a student</DialogTitle>
              <DialogDescription>
                Create a new account, or link a student who already uses EDUsphere.
              </DialogDescription>
            </DialogHeader>

            <Tabs value={mode} onValueChange={(v) => setMode(v as 'create' | 'associate')}>
              <TabsList className="w-full">
                <TabsTrigger value="create" className="flex-1">
                  New account
                </TabsTrigger>
                <TabsTrigger value="associate" className="flex-1">
                  Existing account
                </TabsTrigger>
              </TabsList>
            </Tabs>

            <FieldGroup className="gap-4">
              {mode === 'create' ? (
                <>
                  <Field>
                    <FieldLabel htmlFor="new-student-name">Full name</FieldLabel>
                    <Input
                      id="new-student-name"
                      required
                      autoFocus
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="new-student-email">Email</FieldLabel>
                    <Input
                      id="new-student-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                    <FieldDescription>
                      We email a temporary password, or show it once here if email is not configured.
                    </FieldDescription>
                  </Field>
                </>
              ) : (
                <Field>
                  <FieldLabel htmlFor="link-student-id">Email or EDUsphere ID</FieldLabel>
                  <Input
                    id="link-student-id"
                    required
                    autoFocus
                    value={uniqueId}
                    onChange={(e) => setUniqueId(e.target.value)}
                    placeholder="student@email.com or ST-XXXXX"
                  />
                  <FieldDescription>The student keeps their existing password.</FieldDescription>
                </Field>
              )}
              <Field>
                <FieldLabel htmlFor="new-student-class">Class</FieldLabel>
                <Select value={classId} onValueChange={setClassId}>
                  <SelectTrigger id="new-student-class" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Assign later</SelectItem>
                    {classes.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </FieldGroup>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => close(false)} disabled={submitting}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting && <Spinner />}
                {mode === 'associate' ? 'Link student' : 'Add student'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
