import { useEffect, useState } from "react";
import {
  subscribeToPaywall,
  openPaywall,
  type PaywallRequest,
} from "../lib/paywall-bus";
import { PricingPaywallModal } from "./pricing-paywall-modal";

/**
 * Mount once at the app root. Listens for openPaywall() calls anywhere in the
 * renderer and shows the pricing paywall modal. The modal (and its billing
 * queries) only mounts while a paywall request is active.
 */
export function PaywallHost() {
  const [request, setRequest] = useState<PaywallRequest | null>(null);

  useEffect(() => subscribeToPaywall(setRequest), []);

  useEffect(() => {
    return window.collabute.dictation.onPaywall((reason) => {
      if (reason === "PAST_DUE") {
        openPaywall({
          reason: "PAST_DUE",
          requiredTier: "teams",
          variant: "past_due",
          source: "dictation",
        });
        return;
      }
      openPaywall({
        reason: "DICTATION_QUOTA_EXCEEDED",
        requiredTier: "teams",
        variant: "upgrade",
        source: "dictation",
      });
    });
  }, []);

  if (!request) return null;

  return (
    <PricingPaywallModal request={request} onClose={() => setRequest(null)} />
  );
}
