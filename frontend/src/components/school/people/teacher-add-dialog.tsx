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
import { Spinner } from '@/components/ui/spinner';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { api } from '@/lib/api';
import { MultiSelectList, serverMessage, type Option } from '@/components/school/people/people-shared';

type Result =
  | { kind: 'password'; email: string; password: string }
  | { kind: 'emailed'; email: string }
  | null;

export function TeacherAddDialog({
  open,
  onOpenChange,
  classes,
  subjects,
  onAdded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  classes: Option[];
  subjects: Option[];
  onAdded: () => void;
}) {
  const [mode, setMode] = React.useState<'create' | 'associate'>('create');
  const [name, setName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [uniqueId, setUniqueId] = React.useState('');
  const [classIds, setClassIds] = React.useState<string[]>([]);
  const [subjectIds, setSubjectIds] = React.useState<string[]>([]);
  const [submitting, setSubmitting] = React.useState(false);
  const [result, setResult] = React.useState<Result>(null);

  function reset() {
    setMode('create');
    setName('');
    setEmail('');
    setUniqueId('');
    setClassIds([]);
    setSubjectIds([]);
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
    try {
      const payload =
        mode === 'associate'
          ? { mode: 'associate', uniqueId: uniqueId.trim(), classIds, subjectIds }
          : { mode: 'create', name: name.trim(), email: email.trim(), classIds, subjectIds };
      const res = await api.post<{ generatedPassword?: string; credentialDelivery?: string }>(
        '/api/principal/teachers',
        payload
      );
      onAdded();
      if (mode === 'create' && res?.generatedPassword) {
        setResult({ kind: 'password', email: email.trim(), password: res.generatedPassword });
      } else if (mode === 'create' && res?.credentialDelivery === 'email') {
        setResult({ kind: 'emailed', email: email.trim() });
      } else {
        toast.success(mode === 'associate' ? 'Teacher linked to this workspace' : 'Teacher added');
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
              <DialogTitle>Teacher added</DialogTitle>
              <DialogDescription>Give these sign-in details to the teacher.</DialogDescription>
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
              <DialogTitle>Add a teacher</DialogTitle>
              <DialogDescription>
                Create a new account, or link a teacher who already uses EDUsphere.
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

            <div className="max-h-[55vh] space-y-5 overflow-y-auto">
              <FieldGroup className="gap-4">
                {mode === 'create' ? (
                  <>
                    <Field>
                      <FieldLabel htmlFor="new-teacher-name">Full name</FieldLabel>
                      <Input
                        id="new-teacher-name"
                        required
                        autoFocus
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="new-teacher-email">Email</FieldLabel>
                      <Input
                        id="new-teacher-email"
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
                    <FieldLabel htmlFor="link-teacher-id">Email or EDUsphere ID</FieldLabel>
                    <Input
                      id="link-teacher-id"
                      required
                      autoFocus
                      value={uniqueId}
                      onChange={(e) => setUniqueId(e.target.value)}
                      placeholder="teacher@email.com or TR-XXXXX"
                    />
                    <FieldDescription>The teacher keeps their existing password.</FieldDescription>
                  </Field>
                )}
              </FieldGroup>

              <MultiSelectList
                id="new-teacher-subject"
                label="Subjects"
                items={subjects}
                selected={subjectIds}
                onChange={setSubjectIds}
                searchPlaceholder="Filter subjects"
                emptyText="No subjects yet. Add them under Subjects."
              />

              <MultiSelectList
                id="new-teacher-class"
                label="Classes"
                items={classes}
                selected={classIds}
                onChange={setClassIds}
                searchPlaceholder="Filter classes"
                emptyText="No classes yet. Add them under Classes."
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => close(false)} disabled={submitting}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting && <Spinner />}
                {mode === 'associate' ? 'Link teacher' : 'Add teacher'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
