'use client';

import * as React from 'react';
import Link from 'next/link';
import { GraduationCap, Presentation } from 'lucide-react';
import { toast } from 'sonner';
import { FormAlert } from '@/components/auth/auth-ui';
import { PageHeader } from '@/components/app/page-header';
import { DetailList, Panel } from '@/components/app/panel';
import { StatusBadge } from '@/components/app/status-badge';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { api } from '@/lib/api';
import { AppError, logDeveloperError, serverErrorMessage } from '@/lib/error-handler';
import { cn } from '@/lib/utils';
import { useOnboardingSession } from './onboarding-frame';

type JoinResult = { id: string; workspaceName?: string; status?: string };

/** The value the invite stores; the principal sees it when reviewing. */
type RequestedRole = 'Tutor' | 'Student';

const ROLES = [
  { value: 'Tutor', label: 'Teacher', hint: 'Classes, exams, grading', icon: Presentation },
  { value: 'Student', label: 'Student', hint: 'Sit exams, see results', icon: GraduationCap },
] as const;

function errorMessage(err: unknown): string {
  // The join endpoint still refuses callers who have no workspace — which is
  // everyone this screen is for. Say something a person can act on.
  if (err instanceof AppError && err.code === 'NO_WORKSPACE') {
    return 'Something on our side blocked this request. Try again shortly, or ask the principal to add you from their people screens.';
  }
  return serverErrorMessage(err, 'create');
}

/**
 * Joining an institution that already exists: the join code identifies the
 * workspace, and its principal approves the request before any access is
 * granted. The role asked for is recorded on the request, not applied here.
 */
export function JoinWorkspaceForm() {
  const session = useOnboardingSession();

  const [code, setCode] = React.useState('');
  const [requestedRole, setRequestedRole] = React.useState<RequestedRole>(
    session.role === 'tutor' || session.role === 'teacher' ? 'Tutor' : 'Student'
  );
  const [submitting, setSubmitting] = React.useState(false);
  const [fieldError, setFieldError] = React.useState<string | null>(null);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<JoinResult | null>(null);

  const roleLabel = ROLES.find((r) => r.value === requestedRole)?.label ?? requestedRole;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const value = code.trim().toUpperCase();
    if (!value) {
      setFieldError('Enter the join code your institution gave you.');
      return;
    }
    setFieldError(null);
    setServerError(null);
    setSubmitting(true);
    try {
      const data = await api.post<JoinResult>('/api/principal/join-request', {
        joinCode: value,
        requestedRole,
      });
      setResult(data);
      toast.success('Request sent to the principal');
    } catch (err) {
      logDeveloperError(err, { action: 'create', feature: 'join-request' });
      setServerError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  if (result) {
    return (
      <>
        <PageHeader
          title="Request sent"
          description={`The principal of ${result.workspaceName ?? 'the institution'} decides who joins. You get a notification either way.`}
        />
        <Panel title={result.workspaceName ?? 'Institution'} action={<StatusBadge status="pending" />}>
          <div className="space-y-5">
            <DetailList
              items={[
                { label: 'Asked to join as', value: roleLabel },
                { label: 'Your email', value: session.email },
              ]}
            />
            <p className="text-sm text-muted-foreground">
              Nothing else is needed from you. Once you are approved, sign in again and the workspace will be there.
            </p>
            <Button asChild variant="outline">
              <Link href="/workspace/onboarding">Back to options</Link>
            </Button>
          </div>
        </Panel>
      </>
    );
  }

  return (
    <>
      <PageHeader
        back={{ href: '/workspace/onboarding', label: 'Back to options' }}
        title="Join an institution"
        description="Use the join code your institution gave you. Its principal approves the request before you get access."
      />

      {serverError && <FormAlert>{serverError}</FormAlert>}

      <Panel>
        <form onSubmit={submit}>
          <FieldGroup>
            <Field data-invalid={!!fieldError}>
              <FieldLabel htmlFor="joinCode">Join code</FieldLabel>
              <Input
                id="joinCode"
                value={code}
                autoFocus
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                onChange={(e) => {
                  setCode(e.target.value.toUpperCase());
                  setFieldError(null);
                }}
                placeholder="EXM-ABC-1234"
                aria-invalid={!!fieldError}
                className="h-10 font-mono tracking-wide"
              />
              <FieldDescription>Your principal has this code. Ask them if you don’t have it.</FieldDescription>
              {fieldError && <FieldError>{fieldError}</FieldError>}
            </Field>

            <fieldset className="space-y-2">
              <legend className="mb-2 text-sm font-medium">I’m joining as</legend>
              <div className="grid grid-cols-2 gap-2" role="radiogroup">
                {ROLES.map((role) => {
                  const selected = requestedRole === role.value;
                  return (
                    <button
                      key={role.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setRequestedRole(role.value)}
                      className={cn(
                        'flex flex-col items-start gap-2 rounded-lg border p-3 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring',
                        selected ? 'border-foreground bg-accent' : 'hover:bg-accent/50'
                      )}
                    >
                      <role.icon className={cn('size-4', selected ? 'text-foreground' : 'text-muted-foreground')} />
                      <span>
                        <span className="block text-sm font-medium">{role.label}</span>
                        <span className="block text-xs text-muted-foreground">{role.hint}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-muted-foreground">
                The principal sees this on your request and sets your role when they approve it.
              </p>
            </fieldset>

            <Button type="submit" size="lg" className="h-10 w-full" disabled={submitting}>
              {submitting && <Spinner />}
              Send join request
            </Button>
          </FieldGroup>
        </form>
      </Panel>
    </>
  );
}
