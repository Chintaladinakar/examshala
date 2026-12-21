'use client';

import React from 'react';
import { AlertCircle } from 'lucide-react';
import { getUserFriendlyErrorMessage, type ErrorAction } from '@/lib/error-handler';
import { cn } from '@/lib/utils';

type Props = {
  error?: unknown;
  action?: ErrorAction;
  className?: string;
};

export default function InlineError({ error, action, className }: Props) {
  if (!error) return null;
  const message = getUserFriendlyErrorMessage(error, { action });
  if (!message) return null;

  return (
    <div
      role="alert"
      className={cn(
        'mb-4 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm text-destructive',
        className
      )}
    >
      <AlertCircle className="mt-0.5 size-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}
