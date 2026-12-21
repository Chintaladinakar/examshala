'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { REGEXP_ONLY_DIGITS_AND_CHARS } from 'input-otp';
import { ArrowLeft, GraduationCap, Presentation } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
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
import { formatClock } from '@/lib/format';
import { logDeveloperError } from '@/lib/error-handler';
import { cn } from '@/lib/utils';

type Step = 'email' | 'code' | 'details';
type Role = 'student' | 'tutor';

const RESEND_COOLDOWN = 30;

function json(body: unknown): RequestInit {
  return { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

/**
 * Sign-up runs in three steps because the backend only creates an account for
 * an email whose one-time code has been verified (see OTP_SETUP.md):
 *   1. email + role  -> POST /api/auth/request-signup-otp
 *   2. 6-char code   -> POST /api/auth/verify-signup-otp
 *   3. name + password -> POST /api/auth/signup
 */
export default function SignUpPage() {
  const router = useRouter();
  const [step, setStep] = React.useState<Step>('email');
  const [role, setRole] = React.useState<Role>('student');
  const [email, setEmail] = React.useState('');
  const [code, setCode] = React.useState('');
  const [name, setName] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [expiresAt, setExpiresAt] = React.useState<number | null>(null);
  const [resendAt, setResendAt] = React.useState<number>(0);
  const [now, setNow] = React.useState(() => Date.now());
  // Outside production, the backend returns the code when no mail account is
  // configured, so the flow stays testable on a machine without SMTP.
  const [devCode, setDevCode] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (step !== 'code') return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [step]);

  const secondsLeft = expiresAt ? Math.max(0, Math.round((expiresAt - now) / 1000)) : 0;
  const resendIn = Math.max(0, Math.round((resendAt - now) / 1000));

  async function requestCode(e?: React.FormEvent) {
    e?.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const res = await fetchJson<{ data?: { expiresIn?: number; devOtp?: string } }>(
        '/api/auth/request-signup-otp',
        json({ email: email.trim() })
      );
      const ttl = res?.data?.expiresIn ?? 300;
      setDevCode(res?.data?.devOtp ?? null);
      setExpiresAt(Date.now() + ttl * 1000);
      setResendAt(Date.now() + RESEND_COOLDOWN * 1000);
      setNow(Date.now());
      setCode('');
      setStep('code');
      if (step === 'code') setNotice('A new code is on its way.');
    } catch (err) {
      logDeveloperError(err, { action: 'signup', feature: 'request-signup-otp' });
      setError(authErrorMessage(err, 'signup'));
    } finally {
      setLoading(false);
    }
  }

  async function verifyCode(value = code) {
    if (value.length !== 6) return;
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      await fetchJson('/api/auth/verify-signup-otp', json({ email: email.trim(), otp: value.toUpperCase() }));
      setStep('details');
    } catch (err) {
      logDeveloperError(err, { action: 'signup', feature: 'verify-signup-otp' });
      setError(authErrorMessage(err, 'signup'));
      setCode('');
    } finally {
      setLoading(false);
    }
  }

  async function createAccount(e: React.FormEvent) {
    e.preventDefault();
    const problem = passwordProblem(password);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await fetchJson<{ data?: { token?: string; refreshToken?: string } }>(
        '/api/auth/signup',
        json({ name: name.trim(), email: email.trim(), password, role })
      );
      const token = res?.data?.token;
      const refreshToken = res?.data?.refreshToken;
      if (token && refreshToken) {
        await establishSession(token, refreshToken);
        const r = decodeJwtPayload(token)?.role as string | undefined;
        router.replace(r ? getDashboardPathForRole(r) : '/');
        router.refresh();
        return;
      }
      router.replace('/signin');
    } catch (err) {
      logDeveloperError(err, { action: 'signup', feature: 'signup' });
      setError(authErrorMessage(err, 'signup'));
      setLoading(false);
    }
  }

  return (
    <>
      <StepIndicator step={step} />

      {step === 'email' && (
        <>
          <AuthHeading
            title="Create your account"
            description="We'll email you a code to confirm the address belongs to you."
          />
          {error && <FormAlert>{error}</FormAlert>}
          <form onSubmit={requestCode}>
            <FieldGroup className="gap-5">
              <fieldset className="space-y-2">
                <legend className="mb-2 text-sm font-medium">I'm joining as</legend>
                <div className="grid grid-cols-2 gap-2" role="radiogroup">
                  {(
                    [
                      { value: 'student', label: 'Student', hint: 'Take exams, see results', icon: GraduationCap },
                      { value: 'tutor', label: 'Teacher', hint: 'Run classes and exams', icon: Presentation },
                    ] as const
                  ).map((opt) => {
                    const selected = role === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => setRole(opt.value)}
                        className={cn(
                          'flex flex-col items-start gap-2 rounded-lg border p-3 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring',
                          selected ? 'border-foreground bg-accent' : 'hover:bg-accent/50'
                        )}
                      >
                        <opt.icon className={cn('size-4', selected ? 'text-foreground' : 'text-muted-foreground')} />
                        <span>
                          <span className="block text-sm font-medium">{opt.label}</span>
                          <span className="block text-xs text-muted-foreground">{opt.hint}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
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
                Send code
              </Button>
            </FieldGroup>
          </form>
        </>
      )}

      {step === 'code' && (
        <>
          <AuthHeading
            title="Check your email"
            description={
              <>
                Enter the 6-character code we sent to <span className="font-medium text-foreground">{email}</span>.
              </>
            }
          />
          {error && <FormAlert>{error}</FormAlert>}
          {notice && !error && <FormAlert tone="info">{notice}</FormAlert>}
          {devCode && (
            <FormAlert tone="info">
              <p className="font-medium">Development build</p>
              <p className="mt-0.5 text-muted-foreground">
                No email account is configured, so the code is shown here instead:{' '}
                <span className="font-mono font-medium text-foreground">{devCode}</span>
              </p>
            </FormAlert>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void verifyCode();
            }}
          >
            <FieldGroup className="gap-5">
              <Field>
                <FieldLabel htmlFor="otp" className="sr-only">
                  Verification code
                </FieldLabel>
                <InputOTP
                  id="otp"
                  maxLength={6}
                  pattern={REGEXP_ONLY_DIGITS_AND_CHARS}
                  value={code}
                  onChange={(v) => setCode(v.toUpperCase())}
                  onComplete={(v: string) => void verifyCode(v.toUpperCase())}
                  autoFocus
                  disabled={loading}
                  containerClassName="justify-between"
                  inputMode="text"
                  autoComplete="one-time-code"
                >
                  <InputOTPGroup className="w-full justify-between gap-2 *:data-[slot=input-otp-slot]:h-12 *:data-[slot=input-otp-slot]:w-full *:data-[slot=input-otp-slot]:rounded-lg *:data-[slot=input-otp-slot]:border *:data-[slot=input-otp-slot]:text-lg *:data-[slot=input-otp-slot]:font-medium">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <InputOTPSlot key={i} index={i} />
                    ))}
                  </InputOTPGroup>
                </InputOTP>
                <FieldDescription className="tabular">
                  {secondsLeft > 0 ? `Code expires in ${formatClock(secondsLeft)}` : 'This code has expired. Send a new one.'}
                </FieldDescription>
              </Field>
              <Button type="submit" size="lg" className="h-10 w-full" disabled={loading || code.length !== 6}>
                {loading && <Spinner />}
                Verify email
              </Button>
              <div className="flex items-center justify-between text-sm">
                <button
                  type="button"
                  onClick={() => {
                    setStep('email');
                    setError(null);
                    setNotice(null);
                  }}
                  className="inline-flex items-center gap-1.5 text-muted-foreground outline-none hover:text-foreground focus-visible:text-foreground"
                >
                  <ArrowLeft className="size-3.5" />
                  Change email
                </button>
                <button
                  type="button"
                  onClick={() => void requestCode()}
                  disabled={loading || resendIn > 0}
                  className="text-muted-foreground outline-none tabular hover:text-foreground focus-visible:text-foreground disabled:pointer-events-none disabled:opacity-60"
                >
                  {resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend code'}
                </button>
              </div>
            </FieldGroup>
          </form>
        </>
      )}

      {step === 'details' && (
        <>
          <AuthHeading
            title="Almost there"
            description={
              <>
                <span className="font-medium text-foreground">{email}</span> is verified. Add your name and choose a password.
              </>
            }
          />
          {error && <FormAlert>{error}</FormAlert>}
          <form onSubmit={createAccount}>
            <FieldGroup className="gap-5">
              <Field>
                <FieldLabel htmlFor="name">Full name</FieldLabel>
                <Input
                  id="name"
                  autoComplete="name"
                  required
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="As it appears on school records"
                  className="h-10"
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="password">Password</FieldLabel>
                <PasswordInput
                  id="password"
                  autoComplete="new-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-10"
                />
                <PasswordChecklist value={password} className="mt-1" />
              </Field>
              <Button
                type="submit"
                size="lg"
                className="h-10 w-full"
                disabled={loading || !name.trim() || passwordProblem(password) !== null}
              >
                {loading && <Spinner />}
                Create account
              </Button>
            </FieldGroup>
          </form>
        </>
      )}

      <p className="mt-8 text-sm text-muted-foreground">
        Already have an account?{' '}
        <Link href="/signin" className="font-medium text-foreground underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
    </>
  );
}

function StepIndicator({ step }: { step: Step }) {
  const steps: Step[] = ['email', 'code', 'details'];
  const index = steps.indexOf(step);
  return (
    <div className="mb-8 flex items-center gap-1.5" aria-label={`Step ${index + 1} of 3`}>
      {steps.map((s, i) => (
        <span
          key={s}
          className={cn('h-0.5 flex-1 rounded-full transition-colors duration-300', i <= index ? 'bg-foreground' : 'bg-border')}
        />
      ))}
    </div>
  );
}
