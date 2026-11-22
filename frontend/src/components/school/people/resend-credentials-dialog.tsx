'use client';

import * as React from 'react';
import { MailCheck } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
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
import { api } from '@/lib/api';
import { serverMessage } from '@/components/school/people/people-shared';

export type CredentialTarget = { id: string; name: string; email: string };

/**
 * Issues a new temporary password for a teacher or student and hands it over the
 * same way adding an account does: emailed when the server has mail configured,
 * otherwise shown once for the principal to copy.
 *
 * The confirmation is destructive — the member's current password stops working —
 * so it goes through `ConfirmDialog` first. The result lives in this component's own
 * state so it survives the parent clearing the selected row when the confirmation
 * closes.
 */
export function ResendCredentialsDialog({
  person,
  open,
  onOpenChange,
  what,
}: {
  person: CredentialTarget | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** "teacher" or "student", for the copy. */
  what: 'teacher' | 'student';
}) {
  const [revealed, setRevealed] = React.useState<{ email: string; password: string } | null>(null);
  const [emailedTo, setEmailedTo] = React.useState<string | null>(null);

  async function resend() {
    if (!person) return;
    try {
      const res = await api.post<{ credentialDelivery?: string; generatedPassword?: string }>(
        `/api/principal/members/${encodeURIComponent(person.id)}/resend-credentials`,
        {}
      );
      if (res?.generatedPassword) {
        setRevealed({ email: person.email, password: res.generatedPassword });
      } else if (res?.credentialDelivery === 'email') {
        setEmailedTo(person.email);
      } else {
        toast.success(`New password issued for ${person.name}`);
      }
    } catch (err) {
      toast.error(serverMessage(err, 'update'));
      throw err;
    }
  }

  return (
    <>
      <ConfirmDialog
        open={open && revealed === null && emailedTo === null}
        onOpenChange={onOpenChange}
        title={person ? `Send ${person.name} a new password?` : 'Send a new password?'}
        description="Their current password stops working straight away, and any device they are still signed in on is signed out. They set their own password the next time they sign in."
        confirmLabel="Send new password"
        destructive
        onConfirm={resend}
      />

      <Dialog
        open={revealed !== null || emailedTo !== null}
        onOpenChange={(next) => {
          if (next) return;
          setRevealed(null);
          setEmailedTo(null);
          onOpenChange(false);
        }}
      >
        <DialogContent className="sm:max-w-md">
          {revealed ? (
            <>
              <DialogHeader>
                <DialogTitle>New password issued</DialogTitle>
                <DialogDescription>
                  Email is not configured on this server, so share these sign-in details with the {what} yourself.
                </DialogDescription>
              </DialogHeader>
              <CredentialReveal email={revealed.email} password={revealed.password} />
              <DialogFooter>
                <Button
                  type="button"
                  onClick={() => {
                    setRevealed(null);
                    onOpenChange(false);
                  }}
                >
                  Done
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <div className="mb-2 flex size-10 items-center justify-center rounded-lg border">
                  <MailCheck className="size-5" />
                </div>
                <DialogTitle>New password sent</DialogTitle>
                <DialogDescription>
                  We emailed a temporary password to{' '}
                  <span className="font-medium text-foreground">{emailedTo}</span>.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button
                  type="button"
                  onClick={() => {
                    setEmailedTo(null);
                    onOpenChange(false);
                  }}
                >
                  Done
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
