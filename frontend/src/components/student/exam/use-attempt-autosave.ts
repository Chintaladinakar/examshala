'use client';

import * as React from 'react';
import { api } from '@/lib/api';
import { normalizeToAppError } from '@/lib/error-handler';

export type SavePatch = { selectedAnswer: unknown; markedForReview: boolean };

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'retrying' | 'offline';

export type SaveState = {
  status: SaveStatus;
  /** Timestamp of the last answer the server confirmed. */
  savedAt: number | null;
  /** Answers written on this device but not yet confirmed by the server. */
  pending: number;
};

type Entry = SavePatch & { id: string };

const RETRY_DELAYS = [1000, 2000, 4000, 8000, 15000];

export function attemptStorageKey(attemptId: string) {
  return `edusphere.attempt.${attemptId}`;
}

type StoredAttempt = {
  answers: Record<string, unknown>;
  flags: Record<string, boolean>;
  pending: Record<string, SavePatch>;
  updatedAt: number;
};

export function readStoredAttempt(attemptId: string): StoredAttempt | null {
  try {
    const raw = window.localStorage.getItem(attemptStorageKey(attemptId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredAttempt;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      answers: parsed.answers ?? {},
      flags: parsed.flags ?? {},
      pending: parsed.pending ?? {},
      updatedAt: parsed.updatedAt ?? 0,
    };
  } catch {
    return null;
  }
}

export function clearStoredAttempt(attemptId: string) {
  try {
    window.localStorage.removeItem(attemptStorageKey(attemptId));
  } catch {
    // Private mode or a full quota: nothing to clean up.
  }
}

/**
 * Keeps answers safe on a bad connection.
 *
 * Every answer goes into a pending map and into localStorage keyed by the
 * attempt before it is sent, and only leaves once the server has confirmed it.
 * Failures retry with backoff; going offline pauses the queue and resumes on
 * reconnect. Nothing is ever dropped silently.
 */
export function useAttemptAutosave(
  attemptId: string | null,
  options: {
    /** The attempt can no longer be written to (submitted, or the window closed). */
    onRejected?: (error: unknown) => void;
  } = {}
) {
  const { onRejected } = options;
  const pendingRef = React.useRef(new Map<string, Entry>());
  const answersRef = React.useRef<Record<string, unknown>>({});
  const flagsRef = React.useRef<Record<string, boolean>>({});
  const attemptRef = React.useRef(attemptId);
  const sendingRef = React.useRef(false);
  const failuresRef = React.useRef(0);
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const stoppedRef = React.useRef(false);
  const rejectedRef = React.useRef(onRejected);
  rejectedRef.current = onRejected;
  attemptRef.current = attemptId;

  const [state, setState] = React.useState<SaveState>({ status: 'idle', savedAt: null, pending: 0 });

  const persist = React.useCallback(() => {
    const id = attemptRef.current;
    if (!id) return;
    const pending: Record<string, SavePatch> = {};
    pendingRef.current.forEach((entry, questionId) => {
      pending[questionId] = { selectedAnswer: entry.selectedAnswer, markedForReview: entry.markedForReview };
    });
    try {
      window.localStorage.setItem(
        attemptStorageKey(id),
        JSON.stringify({
          answers: answersRef.current,
          flags: flagsRef.current,
          pending,
          updatedAt: Date.now(),
        } satisfies StoredAttempt)
      );
    } catch {
      // Storage can be unavailable (private window, quota). The in-memory queue still holds the answer.
    }
  }, []);

  const flush = React.useCallback(async () => {
    const id = attemptRef.current;
    if (!id || stoppedRef.current || sendingRef.current) return;
    if (pendingRef.current.size === 0) return;

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setState((s) => ({ ...s, status: 'offline', pending: pendingRef.current.size }));
      return;
    }

    sendingRef.current = true;
    setState((s) => ({ ...s, status: 'saving', pending: pendingRef.current.size }));

    try {
      while (pendingRef.current.size > 0 && !stoppedRef.current) {
        const [questionId, entry] = pendingRef.current.entries().next().value as [string, Entry];
        await api.patch(`/api/exams/attempts/${encodeURIComponent(id)}/autosave`, {
          questionId,
          selectedAnswer: entry.selectedAnswer,
          markedForReview: entry.markedForReview,
        });
        // A newer answer for the same question may have arrived while this one was in flight.
        if (pendingRef.current.get(questionId)?.id === entry.id) pendingRef.current.delete(questionId);
        persist();
      }
      failuresRef.current = 0;
      setState({ status: 'saved', savedAt: Date.now(), pending: pendingRef.current.size });
    } catch (error) {
      const appError = normalizeToAppError(error, { action: 'update' });
      const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
      // 403 means the attempt is closed server-side: retrying would only fail again.
      if (appError.status === 403 || appError.status === 404) {
        stoppedRef.current = true;
        setState((s) => ({ ...s, status: 'retrying', pending: pendingRef.current.size }));
        rejectedRef.current?.(appError);
      } else {
        failuresRef.current += 1;
        setState((s) => ({
          ...s,
          status: isOffline || appError.kind === 'network' ? 'offline' : 'retrying',
          pending: pendingRef.current.size,
        }));
        const delay = RETRY_DELAYS[Math.min(failuresRef.current - 1, RETRY_DELAYS.length - 1)];
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => void flush(), delay);
      }
    } finally {
      sendingRef.current = false;
    }
  }, [persist]);

  /** Record an answer (or a review flag) and get it to the server. */
  const save = React.useCallback(
    (questionId: string, patch: SavePatch) => {
      answersRef.current = { ...answersRef.current, [questionId]: patch.selectedAnswer };
      flagsRef.current = { ...flagsRef.current, [questionId]: patch.markedForReview };
      pendingRef.current.set(questionId, { ...patch, id: `${Date.now()}-${Math.random()}` });
      persist();
      setState((s) => ({ ...s, pending: pendingRef.current.size }));
      void flush();
    },
    [flush, persist]
  );

  /** Keep the server's copy of the clock roughly in step. Never blocks an answer. */
  const syncTime = React.useCallback((timeRemainingSeconds: number) => {
    const id = attemptRef.current;
    if (!id || stoppedRef.current) return;
    void api
      .patch(`/api/exams/attempts/${encodeURIComponent(id)}/autosave`, { timeRemainingSeconds })
      .catch(() => {
        // The server derives the real deadline from startedAt; this is only a convenience.
      });
  }, []);

  /**
   * Push everything still pending before submitting, including a save that is
   * already in flight, so no answer lands after the attempt closes.
   */
  const flushNow = React.useCallback(async () => {
    const startedAt = Date.now();
    while (sendingRef.current && Date.now() - startedAt < 5000) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    if (pendingRef.current.size === 0) return;
    await flush();
  }, [flush]);

  /** Seed the queue from a previous session on this device. */
  const hydrate = React.useCallback(
    (answers: Record<string, unknown>, flags: Record<string, boolean>, pending: Record<string, SavePatch>) => {
      answersRef.current = { ...answers };
      flagsRef.current = { ...flags };
      Object.entries(pending).forEach(([questionId, patch]) => {
        pendingRef.current.set(questionId, { ...patch, id: `${Date.now()}-${Math.random()}` });
      });
      if (pendingRef.current.size > 0) {
        setState((s) => ({ ...s, pending: pendingRef.current.size }));
        void flush();
      }
    },
    [flush]
  );

  const stop = React.useCallback(() => {
    stoppedRef.current = true;
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  React.useEffect(() => {
    function onOnline() {
      failuresRef.current = 0;
      void flush();
    }
    function onOffline() {
      if (pendingRef.current.size > 0) {
        setState((s) => ({ ...s, status: 'offline' }));
      }
    }
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [flush]);

  return { state, save, syncTime, flushNow, hydrate, stop };
}
