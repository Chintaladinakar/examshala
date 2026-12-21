'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { signOutEverywhere } from '@/lib/client-auth';

/**
 * A parent has no shell, so no account menu to sign out from. Without this they would be
 * stuck on this page with a valid session and no way off it.
 */
export function SignOutButton({ variant = 'ghost' }: { variant?: 'ghost' | 'outline' }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);

  return (
    <Button
      type="button"
      variant={variant}
      size={variant === 'outline' ? 'lg' : 'sm'}
      className={variant === 'outline' ? 'h-10' : undefined}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          router.push(await signOutEverywhere());
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? <Spinner /> : <LogOut />}
      Sign out
    </Button>
  );
}
