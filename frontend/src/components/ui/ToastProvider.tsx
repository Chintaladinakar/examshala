'use client';

import React from 'react';
import { toast } from 'sonner';
import { getUserFriendlyErrorMessage, type ErrorAction } from '@/lib/error-handler';

/**
 * Compatibility layer over Sonner.
 *
 * Existing screens call `useToast().showError(err, { action })` and
 * `useToast().showMessage(text, kind)`. Both now route to Sonner, which is
 * mounted once in app/layout.tsx via <Toaster />. New screens can import
 * `toast` from 'sonner' directly.
 */

type ToastKind = 'error' | 'success' | 'info';

type ShowErrorOptions = {
  action?: ErrorAction;
};

type ToastApi = {
  showError: (err: unknown, opts?: ShowErrorOptions) => void;
  showMessage: (message: string, kind?: ToastKind) => void;
};

const api: ToastApi = {
  showError(err, opts) {
    toast.error(getUserFriendlyErrorMessage(err, { action: opts?.action }));
  },
  showMessage(message, kind = 'info') {
    if (kind === 'error') toast.error(message);
    else if (kind === 'success') toast.success(message);
    else toast(message);
  },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

export function useToast(): ToastApi {
  return api;
}
