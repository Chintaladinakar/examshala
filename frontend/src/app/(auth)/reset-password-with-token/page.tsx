'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Spinner } from '@/components/ui/spinner';
import {
  AuthHeading,
  FormAlert,
  PasswordChecklist,
  PasswordInput,
  authErrorMessage,
  passwordProblem,
} from '@/components/auth/auth-ui';
import { fetchJson } from '@/lib/api';
import { logDeveloperError } from '@/lib/error-handler';

function TokenReset() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get('token') ?? '';
  const [password, setPassword] = React.useState('');
  const [confirm, setConfirm] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  const mismatch = confirm.length > 0 && confirm !== password;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const problem = passwordProblem(password);
    if (problem) return setError(problem);
    if (password !== confirm) return setError('The two passwords don’t match.');
    setError(null);
    setLoading(true);
    try {
      await fetchJson('/api/auth/reset-password-with-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      router.replace('/signin?reset=1');
    } catch (err) {
      logDeveloperError(err, { action: 'reset_password', feature: 'token-reset' });
      setError(authErrorMessage(err, 'reset_password'));
      setLoading(false);
    }
  }

  if (!token) {
    return (
      <>
        <AuthHeading
          title="This link isn’t complete"
          description="The reset link is missing its token. Open the link from your email again, or request a new one."
        />
        <Button asChild size="lg" className="h-10 w-full">
          <Link href="/forgot-password">Request a new link</Link>
        </Button>
      </>
    );
  }

  return (
    <>
      <AuthHeading title="Choose a new password" description="After saving, you'll sign in with the new password." />
      {error && (
        <FormAlert>
          {error}{' '}
          {/expired|invalid/i.test(error) && (
            <Link href="/forgot-password" className="font-medium underline underline-offset-4">
              Request a new link
            </Link>
          )}
        </FormAlert>
      )}
      <form onSubmit={onSubmit}>
        <FieldGroup className="gap-5">
          <Field>
            <FieldLabel htmlFor="password">New password</FieldLabel>
            <PasswordInput
              id="password"
              autoComplete="new-password"
              required
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-10"
            />
            <PasswordChecklist value={password} className="mt-1" />
          </Field>
          <Field data-invalid={mismatch || undefined}>
            <FieldLabel htmlFor="confirm">Confirm new password</FieldLabel>
            <PasswordInput
              id="confirm"
              autoComplete="new-password"
              required
              aria-invalid={mismatch || undefined}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="h-10"
            />
            {mismatch && <FieldError>Passwords don’t match yet.</FieldError>}
          </Field>
          <Button
            type="submit"
            size="lg"
            className="h-10 w-full"
            disabled={loading || passwordProblem(password) !== null || password !== confirm}
          >
            {loading && <Spinner />}
            Save password
          </Button>
        </FieldGroup>
      </form>
    </>
  );
}

export default function ResetPasswordWithTokenPage() {
  return (
    <React.Suspense fallback={null}>
      <TokenReset />
    </React.Suspense>
  );
}
