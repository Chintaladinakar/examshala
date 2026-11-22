'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, MailCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { AuthHeading, FormAlert, authErrorMessage } from '@/components/auth/auth-ui';
import { fetchJson } from '@/lib/api';
import { logDeveloperError } from '@/lib/error-handler';

export default function ForgotPasswordPage() {
  const [email, setEmail] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [sent, setSent] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [devLink, setDevLink] = React.useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetchJson<{ data?: { resetLink?: string } }>('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      // The backend only returns a link outside production, for testing without email delivery.
      setDevLink(res?.data?.resetLink ?? null);
      setSent(true);
    } catch (err) {
      logDeveloperError(err, { action: 'forgot_password', feature: 'forgot-password' });
      setError(authErrorMessage(err, 'forgot_password'));
    } finally {
      setLoading(false);
    }
  }

  if (sent) {
    return (
      <>
        <div className="mb-6 flex size-10 items-center justify-center rounded-lg border">
          <MailCheck className="size-5" />
        </div>
        <AuthHeading
          title="Check your inbox"
          description={
            <>
              If an account exists for <span className="font-medium text-foreground">{email}</span>, we've sent a link to
              reset its password. The link works once and expires soon.
            </>
          }
        />
        {devLink && (
          <FormAlert tone="info">
            <p className="font-medium">Development build</p>
            <p className="mt-0.5 text-muted-foreground">Email delivery is skipped outside production.</p>
            <Link href={devLink} className="mt-2 inline-block font-medium underline underline-offset-4">
              Open the reset link
            </Link>
          </FormAlert>
        )}
        <div className="flex flex-col gap-2">
          <Button asChild size="lg" className="h-10 w-full">
            <Link href="/signin">Back to sign in</Link>
          </Button>
          <Button variant="ghost" className="w-full" onClick={() => setSent(false)}>
            Use a different email
          </Button>
        </div>
      </>
    );
  }

  return (
    <>
      <Link
        href="/signin"
        className="mb-8 inline-flex items-center gap-1.5 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:text-foreground"
      >
        <ArrowLeft className="size-3.5" />
        Sign in
      </Link>
      <AuthHeading title="Reset your password" description="Enter your account email and we'll send you a reset link." />
      {error && <FormAlert>{error}</FormAlert>}
      <form onSubmit={onSubmit}>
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
          <Button type="submit" size="lg" className="h-10 w-full" disabled={loading}>
            {loading && <Spinner />}
            Send reset link
          </Button>
        </FieldGroup>
      </form>
    </>
  );
}
