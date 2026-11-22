'use client';

import * as React from 'react';
import { AlertCircle, Check, Eye, EyeOff, Info } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { AppError, type ErrorAction } from '@/lib/error-handler';
import { cn } from '@/lib/utils';

// Kept under its original name; the implementation now lives in lib/error-handler.
export { serverErrorMessage as authErrorMessage } from '@/lib/error-handler';

/* -------------------------------------------------------------------------- */
/* Heading                                                                     */
/* -------------------------------------------------------------------------- */

export function AuthHeading({ title, description }: { title: React.ReactNode; description?: React.ReactNode }) {
  return (
    <div className="mb-8 space-y-2">
      <h1 className="text-2xl font-semibold tracking-[-0.03em]">{title}</h1>
      {description && <p className="text-sm text-muted-foreground">{description}</p>}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Alerts                                                                      */
/* -------------------------------------------------------------------------- */

export function FormAlert({
  tone = 'error',
  children,
  className,
}: {
  tone?: 'error' | 'info';
  children: React.ReactNode;
  className?: string;
}) {
  const Icon = tone === 'error' ? AlertCircle : Info;
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'mb-6 flex gap-2.5 rounded-lg border px-3 py-2.5 text-sm',
        tone === 'error' ? 'border-destructive/30 bg-destructive/5 text-destructive' : 'border-border bg-muted/50 text-foreground',
        className
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}


/* -------------------------------------------------------------------------- */
/* Password                                                                    */
/* -------------------------------------------------------------------------- */

export const PASSWORD_RULES: { id: string; label: string; test: (v: string) => boolean }[] = [
  { id: 'length', label: 'At least 8 characters', test: (v) => v.length >= 8 },
  { id: 'upper', label: 'One uppercase letter', test: (v) => /[A-Z]/.test(v) },
  { id: 'lower', label: 'One lowercase letter', test: (v) => /[a-z]/.test(v) },
  { id: 'digit', label: 'One number', test: (v) => /[0-9]/.test(v) },
];

/** Mirrors backend/src/lib/password-policy.ts. Returns the first failing rule's message, or null. */
export function passwordProblem(value: string): string | null {
  const failing = PASSWORD_RULES.find((r) => !r.test(value));
  return failing ? `Password needs ${failing.label.toLowerCase()}.` : null;
}

export const PasswordInput = React.forwardRef<HTMLInputElement, React.ComponentProps<typeof Input>>(
  function PasswordInput({ className, ...props }, ref) {
    const [visible, setVisible] = React.useState(false);
    return (
      <div className="relative">
        <Input ref={ref} type={visible ? 'text' : 'password'} className={cn('pr-10', className)} {...props} />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          className="absolute right-1 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
    );
  }
);

export function PasswordChecklist({ value, className }: { value: string; className?: string }) {
  return (
    <ul className={cn('grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs', className)} aria-label="Password requirements">
      {PASSWORD_RULES.map((rule) => {
        const ok = rule.test(value);
        return (
          <li key={rule.id} className={cn('flex items-center gap-1.5 transition-colors', ok ? 'text-foreground' : 'text-muted-foreground')}>
            <span
              aria-hidden="true"
              className={cn(
                'flex size-3.5 items-center justify-center rounded-full border transition-colors',
                ok ? 'border-foreground bg-foreground text-background' : 'border-border'
              )}
            >
              {ok && <Check className="size-2.5" strokeWidth={3} />}
            </span>
            <span>
              {rule.label}
              <span className="sr-only">{ok ? ' (met)' : ' (not met)'}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/* -------------------------------------------------------------------------- */
/* Session handoff                                                             */
/* -------------------------------------------------------------------------- */

/**
 * Hands the tokens from an auth response to our own Next.js server, which
 * stores them as HttpOnly cookies. Throws if the server rejects them.
 */
export async function establishSession(token: string, refreshToken: string): Promise<void> {
  const res = await fetch('/api/auth/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, refreshToken }),
  });
  if (!res.ok) {
    throw new AppError('Could not start your session', { kind: 'http', status: res.status });
  }
}
