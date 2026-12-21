'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { AuthHeading, FormAlert, PasswordInput, authErrorMessage, establishSession } from '@/components/auth/auth-ui';
import { fetchJson } from '@/lib/api';
import { decodeJwtPayload, getDashboardPathForRole } from '@/lib/auth';
import { logDeveloperError } from '@/lib/error-handler';

type SignInResponse = {
  data: {
    token: string;
    refreshToken: string;
    user?: { id: string; name: string; email: string; role: string; firstLogin?: boolean };
  };
};

const NOTICE: Record<string, { tone: 'error' | 'info'; text: string }> = {
  unauthorized: { tone: 'info', text: 'Sign in to continue. If you just reset your password, use the new one.' },
  suspended: { tone: 'error', text: 'This workspace has been suspended. Contact your platform administrator.' },
  expired: { tone: 'info', text: 'Your session ended. Sign in again to pick up where you left off.' },
};

function SignInForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  const notice = NOTICE[params.get('error') ?? ''];
  const justReset = params.get('reset') === '1';

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetchJson<SignInResponse>('/api/auth/signin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });

      const token = res?.data?.token;
      if (!token) throw new Error('No session token in the sign-in response');

      // First sign-in with a temporary password: set a new one before entering.
      // The temporary password stays in sessionStorage, never in the URL.
      if (res.data.user?.firstLogin) {
        sessionStorage.setItem('temp_password', password);
        router.push(`/reset-password?email=${encodeURIComponent(email.trim())}`);
        return;
      }

      await establishSession(token, res.data.refreshToken);
      const role = decodeJwtPayload(token)?.role as string | undefined;
      router.replace(role ? getDashboardPathForRole(role) : '/');
      router.refresh();
    } catch (err) {
      logDeveloperError(err, { action: 'login', feature: 'signin' });
      setError(authErrorMessage(err, 'login'));
      setLoading(false);
    }
  }

  return (
    <>
      <AuthHeading title="Sign in" description="Use the email address your institution has on record." />

      {justReset && !error && <FormAlert tone="info">Password updated. Sign in with your new password.</FormAlert>}
      {notice && !error && !justReset && <FormAlert tone={notice.tone}>{notice.text}</FormAlert>}
      {error && <FormAlert>{error}</FormAlert>}

      <form onSubmit={onSubmit} noValidate={false}>
        <FieldGroup className="gap-5">
          <Field>
            <FieldLabel htmlFor="email">Email</FieldLabel>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              required
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@school.edu"
              className="h-10"
            />
          </Field>
          <Field>
            <div className="flex items-center justify-between">
              <FieldLabel htmlFor="password">Password</FieldLabel>
              <Link
                href="/forgot-password"
                className="text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:text-foreground"
              >
                Forgot password?
              </Link>
            </div>
            <PasswordInput
              id="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-10"
            />
          </Field>
          <Button type="submit" size="lg" className="mt-1 h-10 w-full" disabled={loading}>
            {loading && <Spinner />}
            {loading ? 'Signing in' : 'Sign in'}
          </Button>
        </FieldGroup>
      </form>

      <p className="mt-8 text-sm text-muted-foreground">
        New to EDUsphere?{' '}
        <Link href="/signup" className="font-medium text-foreground underline-offset-4 hover:underline">
          Create an account
        </Link>
      </p>
    </>
  );
}

export default function SignInPage() {
  return (
    <React.Suspense fallback={null}>
      <SignInForm />
    </React.Suspense>
  );
}
