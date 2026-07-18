import { toast } from "@renderer/lib/toast";
import { cleanIpcErrorMessage } from "@renderer/lib/ipc-error";
import { detectSubscriptionGateFromMessage } from "@renderer/lib/subscription-gate";
import { openPaywall } from "./paywall-bus";

/**
 * Error handler for calls that can hit gateway subscription gates (premium
 * integration paths, recording, AI usage): opens the pricing paywall for gate
 * errors, falls back to a regular error toast otherwise.
 */
export function showGateOrErrorToast(
  error: unknown,
  fallback: string,
  source?: string
): void {
  const message =
    error instanceof Error
      ? cleanIpcErrorMessage(error)
      : typeof error === "string"
        ? error
        : "";

  const gate = detectSubscriptionGateFromMessage(message);
  if (gate) {
    openPaywall({ ...gate, source });
    return;
  }

  toast.error(message || fallback);
}
