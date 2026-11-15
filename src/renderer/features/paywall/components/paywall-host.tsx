import { useEffect, useState } from "react";
import {
  subscribeToPaywall,
  openPaywall,
  type PaywallRequest,
} from "../lib/paywall-bus";
import { PricingPaywallModal } from "./pricing-paywall-modal";
import { getSubscriptionGateFromCode } from "@renderer/lib/subscription-gate";

/**
 * Mount once at the app root. Listens for openPaywall() calls anywhere in the
 * renderer and shows the pricing paywall modal. The modal (and its billing
 * queries) only mounts while a paywall request is active.
 */
export function PaywallHost({
  onOpenChange,
}: {
  onOpenChange?: (open: boolean) => void;
}) {
  const [request, setRequest] = useState<PaywallRequest | null>(null);
  const open = request !== null;

  useEffect(() => subscribeToPaywall(setRequest), []);

  useEffect(() => {
    onOpenChange?.(open);
  }, [onOpenChange, open]);

  useEffect(() => {
    // Dictation reports PAST_DUE; Obvee (double-tap ⌘) reports
    // OBVEE_MINUTES_EXHAUSTED and PLAN_REQUIRED_PRO.
    return window.collabute.dictation.onPaywall((reason) => {
      const gate =
        reason === "PAST_DUE" ||
        reason === "OBVEE_MINUTES_EXHAUSTED" ||
        reason === "PLAN_REQUIRED_PRO"
          ? getSubscriptionGateFromCode(reason)
          : null;
      if (!gate) return;
      openPaywall({
        ...gate,
        source: reason === "PAST_DUE" ? "dictation" : "obvee",
      });
    });
  }, []);

  if (!request) return null;

  return (
    <PricingPaywallModal request={request} onClose={() => setRequest(null)} />
  );
}
