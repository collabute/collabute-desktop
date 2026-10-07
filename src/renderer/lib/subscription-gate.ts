import type { BillingTier } from "@shared/types";
import { cleanIpcErrorMessage } from "./ipc-error";

export type SubscriptionGateVariant = "upgrade" | "past_due";

export interface SubscriptionGate {
  reason: string;
  requiredTier: BillingTier;
  variant: SubscriptionGateVariant;
}

// Canonical gate reason codes emitted by the gateway's EntitlementService.
const GATE_CODES: Record<string, Omit<SubscriptionGate, "reason"> & { reason?: string }> = {
  PREMIUM_FEATURE_REQUIRES_PAID_PLAN: { requiredTier: "teams", variant: "upgrade" },
  TEAMS_PLAN_REQUIRED: { requiredTier: "teams", variant: "upgrade" },
  TEAM_PLAN_REQUIRED: { reason: "TEAMS_PLAN_REQUIRED", requiredTier: "teams", variant: "upgrade" },
  SMALL_TEAMS_PLAN_REQUIRED: {
    reason: "TEAMS_PLAN_REQUIRED",
    requiredTier: "teams",
    variant: "upgrade",
  },
  SMALL_TEAM_PLAN_REQUIRED: {
    reason: "TEAMS_PLAN_REQUIRED",
    requiredTier: "teams",
    variant: "upgrade",
  },
  BUSINESSES_PLAN_REQUIRED: { requiredTier: "businesses", variant: "upgrade" },
  BUSINESS_PLAN_REQUIRED: {
    reason: "BUSINESSES_PLAN_REQUIRED",
    requiredTier: "businesses",
    variant: "upgrade",
  },
  BIG_TEAMS_PLAN_REQUIRED: {
    reason: "BUSINESSES_PLAN_REQUIRED",
    requiredTier: "businesses",
    variant: "upgrade",
  },
  BIG_TEAM_PLAN_REQUIRED: {
    reason: "BUSINESSES_PLAN_REQUIRED",
    requiredTier: "businesses",
    variant: "upgrade",
  },
  TEAM_SIZE_REQUIRES_SUBSCRIPTION: { requiredTier: "teams", variant: "upgrade" },
  FREE_QUOTA_EXCEEDED: { requiredTier: "teams", variant: "upgrade" },
  DICTATION_QUOTA_EXCEEDED: { requiredTier: "teams", variant: "upgrade" },
  PAST_DUE: { requiredTier: "teams", variant: "past_due" },
};

export function getSubscriptionGateFromCode(
  code: string | undefined,
  requiredTier?: BillingTier
): SubscriptionGate | null {
  if (!code) return null;
  const entry = GATE_CODES[code];
  if (!entry) return null;

  return {
    reason: entry.reason ?? code,
    requiredTier:
      requiredTier && requiredTier !== "starter" ? requiredTier : entry.requiredTier,
    variant: entry.variant,
  };
}

// Message contract with gateway.controller.ts (collabute-gateway). Gate errors
// cross the IPC boundary as plain message strings, so detection matches the
// gateway's fixed gate copy. Update both sides together when copy changes.
const MESSAGE_RULES: Array<{ pattern: RegExp; reason: string }> = [
  {
    pattern: /billing is past due|billing payment is updated/i,
    reason: "PAST_DUE",
  },
  {
    pattern: /requires a paid plan/i,
    reason: "PREMIUM_FEATURE_REQUIRES_PAID_PLAN",
  },
  // Accept both the current gateway copy ("Business" / "Pro") and the
  // pre-per-seat copy ("Businesses" / "Teams") while versions overlap.
  {
    pattern: /upgrades? to business(es)?\b/i,
    reason: "BUSINESSES_PLAN_REQUIRED",
  },
  {
    pattern: /upgrades? to (pro|teams)\b/i,
    reason: "TEAMS_PLAN_REQUIRED",
  },
  {
    pattern: /upgrades? from free/i,
    reason: "FREE_QUOTA_EXCEEDED",
  },
];

export function detectSubscriptionGateFromMessage(
  message: string
): SubscriptionGate | null {
  if (!message) return null;

  for (const rule of MESSAGE_RULES) {
    if (rule.pattern.test(message)) {
      return getSubscriptionGateFromCode(rule.reason);
    }
  }

  return null;
}

export function getSubscriptionGateFromError(
  error: unknown
): SubscriptionGate | null {
  if (!(error instanceof Error)) return null;
  return detectSubscriptionGateFromMessage(cleanIpcErrorMessage(error));
}
