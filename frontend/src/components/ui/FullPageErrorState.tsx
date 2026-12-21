import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { getUserFriendlyErrorMessage, type ErrorAction } from '@/lib/error-handler';

type Props = {
  error: unknown;
  action?: ErrorAction;
  title?: string;
  onRetryHref?: string;
};

/** Server-safe full-width error block. Prefer `ErrorState` from components/app/states in client code. */
export default function FullPageErrorState({ error, action, title, onRetryHref }: Props) {
  const message = getUserFriendlyErrorMessage(error, { action });

  return (
    <div role="alert" className="flex flex-col items-center justify-center rounded-xl border bg-card px-6 py-16 text-center">
      <span className="mb-4 flex size-10 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
        <AlertTriangle className="size-5" />
      </span>
      <h2 className="text-base font-medium">{title ?? 'Something went wrong'}</h2>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">{message}</p>
      {onRetryHref ? (
        <a
          href={onRetryHref}
          className="mt-6 inline-flex h-8 items-center justify-center rounded-lg border bg-background px-3 text-sm font-medium outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
        >
          Try again
        </a>
      ) : null}
    </div>
  );
}
