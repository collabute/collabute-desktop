import { randomUUID } from "node:crypto";

/**
 * Short-lived store for OAuth `state` nonces used by deep-link completion flows
 * (Outlook / Teams). The connect handler generates a nonce when launching the
 * browser flow; the completion deep-link handler validates the returned `state`
 * against the stored value to prevent cross-flow code injection (CSRF).
 *
 * Mirrors the loopback (Google) flow's state check, but bridges the two main
 * modules (ipc/handlers.ts launches the flow, index.ts receives the deep link).
 */

const STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes

interface StoredState {
  value: string;
  expiresAt: number;
}

const pendingStates = new Map<string, StoredState>();

function purgeExpired(now = Date.now()): void {
  for (const [key, entry] of pendingStates) {
    if (entry.expiresAt <= now) {
      pendingStates.delete(key);
    }
  }
}

/**
 * Generate and store a fresh `state` nonce for the given OAuth flow key.
 * Returns the nonce, which must be round-tripped through the OAuth flow and
 * validated on completion via {@link consumeOAuthState}.
 */
export function createOAuthState(flowKey: string): string {
  purgeExpired();
  const value = randomUUID();
  pendingStates.set(flowKey, {
    value,
    expiresAt: Date.now() + STATE_TTL_MS,
  });
  return value;
}

/**
 * Validate a returned `state` against the stored nonce for the given flow key,
 * consuming it (single use). Returns true only when a non-empty, non-expired
 * stored nonce exactly matches the returned value.
 */
export function consumeOAuthState(
  flowKey: string,
  returnedState: string | null | undefined
): boolean {
  purgeExpired();
  const stored = pendingStates.get(flowKey);
  if (!stored) {
    return false;
  }
  pendingStates.delete(flowKey);
  if (!returnedState) {
    return false;
  }
  return stored.value === returnedState;
}
