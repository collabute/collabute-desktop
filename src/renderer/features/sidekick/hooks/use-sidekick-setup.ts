import { useCallback, useEffect, useMemo, useState } from "react";
import type { ImessageAgentStatus } from "@shared/types";
import { useCreateImessageSetupCode } from "@renderer/features/integrations/hooks/use-imessage-queries";
import { showPaywallForError } from "@renderer/features/paywall";
import { cleanIpcErrorMessage } from "@renderer/lib/ipc-error";
import {
  isSetupExpired,
  parseStoredSetup,
  setupFromStatus,
  setupSecondsRemaining,
  toStoredSetup,
  type StoredSidekickSetup,
} from "../lib/sidekick-state";

const LEGACY_STORAGE_KEY = "collabute.sidekick.pending-setup";
const STORAGE_KEY_PREFIX = "collabute.sidekick.pending-setup";

function storageKey(scope: string): string {
  return `${STORAGE_KEY_PREFIX}:${scope}`;
}

function readStoredSetup(scope: string | null): StoredSidekickSetup | null {
  try {
    // The former global key could expose one account's setup credential after
    // logout. Never adopt it into a newly authenticated account.
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    if (!scope) return null;
    return parseStoredSetup(
      window.localStorage.getItem(storageKey(scope)),
      new Date()
    );
  } catch {
    return null;
  }
}

function writeStoredSetup(
  scope: string | null,
  setup: StoredSidekickSetup | null
) {
  try {
    if (!scope) return;
    if (setup) {
      window.localStorage.setItem(storageKey(scope), JSON.stringify(setup));
    } else {
      window.localStorage.removeItem(storageKey(scope));
    }
  } catch {
    // Persistence is best-effort; the in-memory copy still works.
  }
}

/**
 * Owns the pending setup code: generation, local persistence (so the code
 * survives navigation and app restarts), a live countdown, and expiry.
 * A backend-provided `status.pendingSetup` always wins over the local cache.
 */
export function useSidekickSetup(
  status: ImessageAgentStatus | undefined,
  storageScope: string | null,
  onLocalPendingSetupChange?: (isPending: boolean) => void
) {
  const [localSetup, setLocalSetup] = useState<StoredSidekickSetup | null>(() =>
    readStoredSetup(storageScope)
  );
  const [now, setNow] = useState(() => new Date());
  const [error, setError] = useState<string | null>(null);
  const createSetupCode = useCreateImessageSetupCode();

  useEffect(() => {
    setLocalSetup(readStoredSetup(storageScope));
    setError(null);
  }, [storageScope]);

  const setup = useMemo(() => {
    const fromStatus = status ? setupFromStatus(status, now) : null;
    return fromStatus ?? localSetup;
  }, [status, localSetup, now]);

  const isExpired = setup ? isSetupExpired(setup, now) : false;
  const secondsRemaining = setup ? setupSecondsRemaining(setup, now) : null;
  const hasLocalPendingSetup = localSetup
    ? !isSetupExpired(localSetup, now)
    : false;

  useEffect(() => {
    onLocalPendingSetupChange?.(hasLocalPendingSetup);
  }, [hasLocalPendingSetup, onLocalPendingSetupChange]);

  // Tick once a second while a countdown is visible.
  useEffect(() => {
    if (!setup?.expiresAt || isExpired) return;
    const interval = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(interval);
  }, [setup?.expiresAt, isExpired]);

  const clear = useCallback(() => {
    setLocalSetup(null);
    writeStoredSetup(storageScope, null);
  }, [storageScope]);

  // Once the agent is connected the code has served its purpose.
  useEffect(() => {
    if (status?.connected) clear();
  }, [status?.connected, clear]);

  const generate = useCallback(() => {
    setError(null);
    createSetupCode.mutate(undefined, {
      onSuccess: (result) => {
        const stored = toStoredSetup(result, new Date());
        if (stored) {
          setLocalSetup(stored);
          writeStoredSetup(storageScope, stored);
          setNow(new Date());
        }
      },
      onError: (err) => {
        if (showPaywallForError(err, "sidekick-setup")) return;
        setError(
          err instanceof Error
            ? cleanIpcErrorMessage(err) ||
                "Couldn't get a setup code. Try again."
            : "Couldn't get a setup code. Try again."
        );
      },
    });
  }, [createSetupCode, storageScope]);

  return {
    setup,
    isExpired,
    secondsRemaining,
    generate,
    isGenerating: createSetupCode.isPending,
    error,
    clear,
  };
}
