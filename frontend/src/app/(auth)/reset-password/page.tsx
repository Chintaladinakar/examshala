'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import {
  AuthHeading,
  FormAlert,
  PasswordChecklist,
  PasswordInput,
  authErrorMessage,
  establishSession,
  passwordProblem,
} from '@/components/auth/auth-ui';
import { fetchJson } from '@/lib/api';
import { decodeJwtPayload, getDashboardPathForRole } from '@/lib/auth';
import { logDeveloperError } from '@/lib/error-handler';

/**
 * First sign-in with a temporary password. The sign-in page stores the
 * temporary password in sessionStorage; if it's missing (page reload, new tab)
 * the user types it here instead.
 */
function FirstLoginReset() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = React.useState('');
  const [tempPassword, setTempPassword] = React.useState('');
  const [hadStoredTemp, setHadStoredTemp] = React.useState(false);
  const [password, setPassword] = React.useState('');
  const [confirm, setConfirm] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    setEmail(params.get('email') ?? '');
    try {
      const stored = sessionStorage.getItem('temp_password') ?? '';
      if (stored) {
        setTempPassword(stored);
        setHadStoredTemp(true);
      }
      sessionStorage.removeItem('temp_password');
    } catch {
      // sessionStorage unavailable; the user enters the temporary password manually.
    }
  }, [params]);

  const mismatch = confirm.length > 0 && confirm !== password;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const problem = passwordProblem(password);
    if (problem) return setError(problem);
    if (password !== confirm) return setError('The two passwords don’t match.');
    if (password === tempPassword) return setError('Choose a password different from the temporary one.');

    setError(null);
    setLoading(true);
    try {
      const res = await fetchJson<{ data: { token: string; refreshToken: string } }>('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), currentPassword: tempPassword, newPassword: password }),
      });
      await establishSession(res.data.token, res.data.refreshToken);
      const role = decodeJwtPayload(res.data.token)?.role as string | undefined;
      router.replace(role ? getDashboardPathForRole(role) : '/');
      router.refresh();
    } catch (err) {
      logDeveloperError(err, { action: 'reset_password', feature: 'first-login-reset' });
      setError(authErrorMessage(err, 'reset_password'));
      setLoading(false);
    }
  }

  return (
    <>
      <AuthHeading
        title="Set your password"
        description="Your account was created with a temporary password. Choose your own to continue."
      />
      {error && <FormAlert>{error}</FormAlert>}
      <form onSubmit={onSubmit}>
        <FieldGroup className="gap-5">
          <Field>
            <FieldLabel htmlFor="email">Email</FieldLabel>
            <Input
              id="email"
              type="email"
              autoComplete="username"
              required
              readOnly={Boolean(params.get('email'))}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-10 read-only:bg-muted/50 read-only:text-muted-foreground"
            />
          </Field>
          {!hadStoredTemp && (
            <Field>
              <FieldLabel htmlFor="temp">Temporary password</FieldLabel>
              <PasswordInput
                id="temp"
                autoComplete="current-password"
                required
                value={tempPassword}
                onChange={(e) => setTempPassword(e.target.value)}
                className="h-10"
              />
            </Field>
          )}
          <Field>
            <FieldLabel htmlFor="password">New password</FieldLabel>
            <PasswordInput
              id="password"
              autoComplete="new-password"
              required
              autoFocus={hadStoredTemp}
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
            disabled={loading || !tempPassword || passwordProblem(password) !== null || password !== confirm}
          >
            {loading && <Spinner />}
            Save and continue
          </Button>
        </FieldGroup>
      </form>
    </>
  );
}

export default function ResetPasswordPage() {
  return (
    <React.Suspense fallback={null}>
      <FirstLoginReset />
    </React.Suspense>
  );
}
