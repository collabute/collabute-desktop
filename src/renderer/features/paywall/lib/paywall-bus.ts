import { getSubscriptionGateFromError } from "@renderer/lib/subscription-gate";
import type { SubscriptionGate } from "@renderer/lib/subscription-gate";

export interface PaywallRequest extends SubscriptionGate {
  /** Where the gate was hit, for analytics (e.g. "slack-connect"). */
  source?: string;
}

type PaywallListener = (request: PaywallRequest) => void;

// Module-level pub/sub so any call site can open the paywall without
// threading React context through hooks. PaywallHost subscribes on mount.
const listeners = new Set<PaywallListener>();

export function openPaywall(request: PaywallRequest): void {
  for (const listener of listeners) {
    listener(request);
  }
}

export function subscribeToPaywall(listener: PaywallListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Open the paywall when the error is a subscription gate. Returns true when
 * handled, so call sites can fall back to their normal error toast otherwise:
 *
 *   if (!showPaywallForError(error, "slack-connect")) toast.error(...)
 */
export function showPaywallForError(error: unknown, source?: string): boolean {
  const gate = getSubscriptionGateFromError(error);
  if (!gate) return false;

  openPaywall({ ...gate, source });
  return true;
}
