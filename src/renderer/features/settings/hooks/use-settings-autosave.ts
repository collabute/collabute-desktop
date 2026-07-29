import { useCallback, useEffect, useRef, useState } from "react";

interface SettingsAutosaveOptions<T> {
  debounceMs?: number;
  fallbackError: string;
  mergePending?: (current: T, next: T) => T;
}

interface SettingsAutosaveResult<T> {
  error: string | null;
  flush: () => void;
  retry: () => void;
  saveNow: (value: T) => void;
  saveSoon: (value: T) => void;
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

/**
 * Serializes settings writes and keeps only the latest queued value.
 *
 * Discrete controls save immediately. Text inputs can use saveSoon and flush
 * on blur, avoiding a request per keystroke without bringing back a form-level
 * save action.
 */
export function useSettingsAutosave<T>(
  save: (value: T) => Promise<unknown>,
  { debounceMs = 500, fallbackError, mergePending }: SettingsAutosaveOptions<T>
): SettingsAutosaveResult<T> {
  const saveRef = useRef(save);
  const mergePendingRef = useRef(mergePending);
  const pendingRef = useRef<T>();
  const failedRef = useRef<T>();
  const timerRef = useRef<number | null>(null);
  const isRunningRef = useRef(false);
  const isMountedRef = useRef(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    saveRef.current = save;
    mergePendingRef.current = mergePending;
  }, [mergePending, save]);

  const drain = useCallback(async () => {
    if (isRunningRef.current) return;
    isRunningRef.current = true;

    while (pendingRef.current !== undefined) {
      const next = pendingRef.current;
      pendingRef.current = undefined;

      try {
        await saveRef.current(next);
        failedRef.current = undefined;
        if (isMountedRef.current) {
          setError(null);
        }
      } catch (saveError) {
        if (
          pendingRef.current !== undefined &&
          mergePendingRef.current !== undefined
        ) {
          pendingRef.current = mergePendingRef.current(
            next,
            pendingRef.current
          );
        } else if (pendingRef.current === undefined) {
          failedRef.current = next;
        }
        if (isMountedRef.current) {
          setError(getErrorMessage(saveError, fallbackError));
        }
        break;
      }
    }

    isRunningRef.current = false;
    if (pendingRef.current !== undefined) {
      void drain();
    }
  }, [fallbackError]);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const enqueue = useCallback((value: T) => {
    const current = pendingRef.current ?? failedRef.current;
    pendingRef.current =
      current !== undefined && mergePendingRef.current
        ? mergePendingRef.current(current, value)
        : value;
    failedRef.current = undefined;
  }, []);

  const saveNow = useCallback(
    (value: T) => {
      clearTimer();
      enqueue(value);
      setError(null);
      void drain();
    },
    [clearTimer, drain, enqueue]
  );

  const saveSoon = useCallback(
    (value: T) => {
      clearTimer();
      enqueue(value);
      setError(null);
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        void drain();
      }, debounceMs);
    },
    [clearTimer, debounceMs, drain, enqueue]
  );

  const flush = useCallback(() => {
    clearTimer();
    void drain();
  }, [clearTimer, drain]);

  const retry = useCallback(() => {
    if (failedRef.current === undefined) return;
    pendingRef.current = failedRef.current;
    failedRef.current = undefined;
    setError(null);
    void drain();
  }, [drain]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      clearTimer();
      if (pendingRef.current !== undefined) {
        void drain();
      }
    };
  }, [clearTimer, drain]);

  return { error, flush, retry, saveNow, saveSoon };
}
