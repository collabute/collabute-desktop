import { isPersonalBillingTier } from "@shared/lib/billing";
import type {
  BillingTier,
  ObveeBalance,
  PersonalBillingTier,
} from "@shared/types";
import { cleanIpcErrorMessage, getIpcErrorInfo } from "./ipc-error";

export type SubscriptionGateVariant = "upgrade" | "past_due";

export interface SubscriptionGate {
  reason: string;
  /** Legacy tier; personal_v2 gates keep a compatibility value here. */
  requiredTier: BillingTier;
  variant: SubscriptionGateVariant;
  /** personal_v2: the plan the gateway named (`requiredTier: "pro" | "enterprise"`). */
  requiredPersonalTier?: PersonalBillingTier;
  /** personal_v2: Obvee balance sent with OBVEE_MINUTES_EXHAUSTED. */
  obvee?: ObveeBalance;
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
  PAST_DUE: { requiredTier: "teams", variant: "past_due" },
  // personal_v2 (per-user plans). requiredTier is only a compatibility value;
  // the paywall reads the plan from the entitlement's `personal` block.
  PLAN_REQUIRED_LITE: {
    requiredTier: "teams",
    variant: "upgrade",
    requiredPersonalTier: "pro",
  },
  PLAN_REQUIRED_PRO: {
    requiredTier: "teams",
    variant: "upgrade",
    requiredPersonalTier: "pro",
  },
  MEETING_LIMIT_REACHED: { requiredTier: "teams", variant: "upgrade" },
  OBVEE_MINUTES_EXHAUSTED: { requiredTier: "teams", variant: "upgrade" },
};

const LEGACY_TIERS = new Set<string>(["starter", "teams", "businesses"]);

export function getSubscriptionGateFromCode(
  code: string | undefined,
  requiredTier?: BillingTier | PersonalBillingTier | string,
  obvee?: ObveeBalance
): SubscriptionGate | null {
  if (!code) return null;
  const entry = GATE_CODES[code];
  if (!entry) return null;

  const legacyTier =
    requiredTier && requiredTier !== "starter" && LEGACY_TIERS.has(requiredTier)
      ? (requiredTier as BillingTier)
      : null;
  const personalTier = isPersonalBillingTier(requiredTier)
    ? requiredTier
    : requiredTier === "lite" || requiredTier === "ultra"
      ? "pro"
      : entry.requiredPersonalTier;

  return {
    reason: entry.reason ?? code,
    requiredTier: legacyTier ?? entry.requiredTier,
    variant: entry.variant,
    ...(personalTier ? { requiredPersonalTier: personalTier } : {}),
    ...(obvee ? { obvee } : {}),
  };
}

// Fallback for errors that reach the renderer without a forwarded code: match
// the gateway's fixed gate copy (gateway.controller.ts in collabute-gateway).
// Update both sides together when copy changes.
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
  {
    pattern: /out of obvee minutes|obvee minutes (are )?(used up|exhausted)/i,
    reason: "OBVEE_MINUTES_EXHAUSTED",
  },
  {
    pattern: /meeting limit (reached|for this month)/i,
    reason: "MEETING_LIMIT_REACHED",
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

/**
 * The paywall gate for a failed request: from the gateway's error code when
 * the main process forwarded one, otherwise from its message (older paths).
 */
export function getSubscriptionGateFromError(
  error: unknown
): SubscriptionGate | null {
  const info = getIpcErrorInfo(error);
  if (info) {
    const gate = getSubscriptionGateFromCode(
      info.code,
      info.requiredTier,
      info.obvee
    );
    if (gate) return gate;
  }
  if (!(error instanceof Error)) return null;
  return detectSubscriptionGateFromMessage(cleanIpcErrorMessage(error));
}
