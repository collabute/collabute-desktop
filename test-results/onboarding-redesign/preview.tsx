import "../home-redesign/fake-time";
import React from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  LoginScreen,
  OnboardingShell,
  OnboardingView,
  PermissionsSetupStep,
  SceneNote,
  SubscriptionSetupStep,
} from "../../src/renderer/features/onboarding/components";
import { installIpcMock } from "../home-redesign/mock-ipc";
import "../../src/renderer/fonts";
import "../../src/renderer/index.css";

const params = new URLSearchParams(location.search);
const view = params.get("view") ?? "login";
document.documentElement.dataset.theme = params.get("theme") === "light" ? "light" : "dark";

const granted = view === "permissions-done";
installIpcMock({
  auth: {
    login: async () => {},
    getUser: async () => ({ id: "u1", email: "b@collabute.com", name: "Behrooz Evans", role: "owner", permissions: [] }),
  },
  permissions: {
    check: async () => ({ microphone: granted ? "granted" : "granted", screen: granted ? "granted" : "denied", notifications: granted ? "granted" : "not-determined" }),
    onChanged: () => () => {},
  },
  billing: {
    getStatus: async () => ({ status: "active", currentTier: "starter", currentPeriodEnd: null }),
    getEntitlement: async () => ({ currentTier: "starter", requiredTier: "teams", requiresPlanUpgrade: true, gates: { reason: null } }),
  },
  org: { getMyPermissions: async () => ({ role: "owner", permissions: [] }) },
});

const noop = () => {};
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

function Content() {
  if (view.startsWith("login"))
    return <LoginScreen authError={view === "login-error" ? "We couldn't sign you in. Try again, or use a different email." : null} />;
  if (view === "profile") return <OnboardingView userName="" onComplete={noop} />;
  if (view === "profile-invited") return <OnboardingView userName="Sara Chen" organizationName="Acme" isPersonalOnboarding onComplete={noop} />;
  if (view.startsWith("permissions"))
    return (
      <OnboardingShell
        step="permissions"
        aside={
          <SceneNote eyebrow="How it listens" className="mt-auto max-w-[360px]">
            <p className="font-display text-[22px] font-light italic leading-snug tracking-[-0.01em]">No bot joins your calls.</p>
            <p className="mt-2 text-[13px] leading-5 text-white/75">Collabute listens on your Mac while you record, and you can stop it any time from the menu bar.</p>
          </SceneNote>
        }
      >
        <PermissionsSetupStep context={view === "permissions-recording" ? "recording" : "initial"} onComplete={noop} />
      </OnboardingShell>
    );
  return <SubscriptionSetupStep onComplete={noop} />;
}

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={queryClient}>
    <Content />
  </QueryClientProvider>
);
