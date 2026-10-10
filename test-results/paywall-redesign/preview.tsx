import React, { useEffect } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PaywallHost, openPaywall } from "../../src/renderer/features/paywall";
import { installIpcMock } from "../home-redesign/mock-ipc";
import "../../src/renderer/fonts";
import "../../src/renderer/index.css";

const params = new URLSearchParams(location.search);
document.documentElement.dataset.theme = params.get("theme") === "light" ? "light" : "dark";
const reason = params.get("reason") ?? "FREE_QUOTA_EXCEEDED";

installIpcMock({
  billing: {
    getStatus: async () => ({ status: "active", currentTier: "starter", currentPeriodEnd: null }),
    getEntitlement: async () => ({
      currentTier: "starter", requiredTier: "teams", requiresPlanUpgrade: false, gates: { reason: null },
      usage: { meetingsUsed: 30, aiActionsUsed: 41 }, freeQuota: { meetingsLimit: 30, aiActionsLimit: 100 },
      usagePeriod: { periodStart: "2026-10-01T00:00:00Z", periodEnd: "2026-11-01T12:00:00Z" }, billingTeamSize: 4,
    }),
    onSuccess: () => () => {},
  },
  dictation: { onPaywall: () => () => {} },
  auth: { getUser: async () => ({ id: "u1", role: "owner", permissions: [] }) },
  org: { getMyPermissions: async () => ({ role: params.get("role") ?? "owner", permissions: [] }) },
});

function Preview() {
  useEffect(() => {
    const t = setTimeout(() => openPaywall({ reason, requiredTier: reason === "BUSINESSES_PLAN_REQUIRED" ? "businesses" : "teams", variant: reason === "PAST_DUE" ? "past_due" : "upgrade", source: "preview" }), 200);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="h-screen w-full bg-cover bg-center" style={{ backgroundImage: "url(/test-results/home-redesign/morning.png)" }}>
      <PaywallHost />
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <Preview />
  </QueryClientProvider>
);
