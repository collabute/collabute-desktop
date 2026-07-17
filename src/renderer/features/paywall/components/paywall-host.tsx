import { useEffect, useState } from "react";
import { subscribeToPaywall, type PaywallRequest } from "../lib/paywall-bus";
import { PricingPaywallModal } from "./pricing-paywall-modal";

/**
 * Mount once at the app root. Listens for openPaywall() calls anywhere in the
 * renderer and shows the pricing paywall modal. The modal (and its billing
 * queries) only mounts while a paywall request is active.
 */
export function PaywallHost() {
  const [request, setRequest] = useState<PaywallRequest | null>(null);

  useEffect(() => subscribeToPaywall(setRequest), []);

  if (!request) return null;

  return (
    <PricingPaywallModal request={request} onClose={() => setRequest(null)} />
  );
}
