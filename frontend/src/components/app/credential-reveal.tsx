'use client';

import * as React from 'react';
import { Check, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';

/**
 * Shows freshly generated sign-in credentials exactly once, with a copy
 * action. Used after creating a student, teacher or principal account when the
 * backend returns a generated password instead of emailing it.
 */
export function CredentialReveal({ email, password, note }: { email: string; password: string; note?: React.ReactNode }) {
  const [copied, setCopied] = React.useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(`Email: ${email}\nTemporary password: ${password}`);
      setCopied(true);
      toast.success('Credentials copied');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Copy failed. Select the text and copy it manually.');
    }
  }

  return (
    <div className="space-y-3">
      <dl className="divide-y rounded-lg border bg-muted/30 text-sm">
        <div className="flex items-center justify-between gap-4 px-3 py-2.5">
          <dt className="text-muted-foreground">Email</dt>
          <dd className="truncate font-medium">{email}</dd>
        </div>
        <div className="flex items-center justify-between gap-4 px-3 py-2.5">
          <dt className="text-muted-foreground">Temporary password</dt>
          <dd className="font-mono text-sm font-medium tracking-wide select-all">{password}</dd>
        </div>
      </dl>
      <p className="text-xs text-muted-foreground">
        {note ?? 'Share these privately. The user is asked to set a new password the first time they sign in. This password is not shown again.'}
      </p>
      <Button type="button" variant="outline" className="w-full" onClick={copy}>
        {copied ? <Check /> : <Copy />}
        {copied ? 'Copied' : 'Copy credentials'}
      </Button>
    </div>
  );
}
