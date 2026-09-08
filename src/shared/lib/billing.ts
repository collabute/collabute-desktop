import type {
  BillingEntitlement,
  BillingInterval,
  BillingStatus,
  BillingTier,
  TeamBillingError,
} from "../types";

const BILLING_TIER_ORDER: Record<BillingTier, number> = {
  starter: 0,
  teams: 1,
  businesses: 2,
};

const DEFAULT_FREE_QUOTA = {
  meetingsLimit: 30,
  aiActionsLimit: 100,
} as const;

const BILLING_UNAVAILABLE_REASONS = new Set([
  "NOT_AUTHENTICATED",
  "OFFLINE",
  "ENTITLEMENT_UNAVAILABLE",
  "ENTITLEMENT_ERROR",
]);

function clampCount(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return 0;
  }

  return Math.max(0, Math.floor(value));
}

function normalizeBillingTier(value: unknown): BillingTier | null {
  if (value === "starter" || value === "teams" || value === "businesses") {
    return value;
  }

  if (value === "free") {
    return "starter";
  }

  if (value === "small_teams") {
    return "teams";
  }

  if (value === "big_teams") {
    return "businesses";
  }

  return null;
}

function normalizeBillingGateReason(value: unknown): string | undefined {
  switch (value) {
    case "SMALL_TEAMS_PLAN_REQUIRED":
      return "TEAMS_PLAN_REQUIRED";
    case "BIG_TEAMS_PLAN_REQUIRED":
      return "BUSINESSES_PLAN_REQUIRED";
    default:
      return typeof value === "string" ? value : undefined;
  }
}

function getUtcMonthBoundaries() {
  const now = new Date();
  const periodStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0)
  );
  const periodEnd = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0, 0)
  );

  return {
    periodStart: periodStart.toISOString(),
    periodEnd: periodEnd.toISOString(),
  };
}

/**
 * Per-seat billing: any paid tier covers any head-count. The only hard rule
 * is that Free is a single seat. (Legacy flat-price workspaces are capped by
 * the gateway, which reports the required tier in the entitlement.)
 */
export function getBillingTierForTeamSize(teamSize: number): BillingTier {
  return teamSize >= 2 ? "teams" : "starter";
}

export function compareBillingTiers(
  left: BillingTier,
  right: BillingTier
): number {
  return BILLING_TIER_ORDER[left] - BILLING_TIER_ORDER[right];
}

export function isBillingTierSufficient(
  currentTier: BillingTier,
  requiredTier: BillingTier
): boolean {
  return compareBillingTiers(currentTier, requiredTier) >= 0;
}

export function getBillingTierLabel(tier: BillingTier): string {
  switch (tier) {
    case "teams":
      return "Pro";
    case "businesses":
      return "Business";
    default:
      return "Free";
  }
}

export function getBillingIntervalLabel(interval: BillingInterval): string {
  return interval === "annual" ? "Annual" : "Monthly";
}

export function getDefaultPaidTier(requiredTier?: BillingTier): BillingTier {
  return requiredTier === "businesses" ? "businesses" : "teams";
}

export type PaidBillingTier = "teams" | "businesses";

// Stripe list prices in USD, per seat. `monthly` is per seat per month;
// `annual` is per seat per year. Keep in sync with the gateway's Stripe products.
export const PAID_TIER_PRICING: Record<
  PaidBillingTier,
  Record<BillingInterval, number>
> = {
  teams: { monthly: 24, annual: 199 },
  businesses: { monthly: 36, annual: 299 },
};

export const TIER_MIN_SEATS: Record<PaidBillingTier, number> = {
  teams: 1,
  businesses: 5,
};

export const TRIAL_DAYS = 14;

/** Seats a checkout or upgrade will bill for: reserved people, never below the tier minimum. */
export function getBillableSeats(
  tier: PaidBillingTier,
  reservedTeamSize: number
): number {
  return Math.max(TIER_MIN_SEATS[tier], reservedTeamSize, 1);
}

export function getPaidBillingTier(tier: BillingTier): PaidBillingTier {
  return tier === "businesses" ? "businesses" : "teams";
}

export function getPaidTierPrice(
  tier: PaidBillingTier,
  interval: BillingInterval
): number {
  return PAID_TIER_PRICING[tier][interval];
}

export function isBillingEntitlementUnavailable(
  entitlement: BillingEntitlement | null | undefined
): boolean {
  return BILLING_UNAVAILABLE_REASONS.has(entitlement?.gates.reason ?? "");
}

export function normalizeBillingStatus(
  raw: Partial<BillingStatus> & Record<string, unknown>
): BillingStatus {
  const inferredTier =
    normalizeBillingTier(raw.currentTier) ??
    (raw.subscribed ? "teams" : "starter");
  const pendingTierValue =
    raw.pendingTierChange &&
    typeof raw.pendingTierChange === "object" &&
    raw.pendingTierChange !== null
      ? (raw.pendingTierChange as unknown as Record<string, unknown>)
      : null;
  const pendingTier = normalizeBillingTier(pendingTierValue?.tier);

  return {
    subscribed: raw.subscribed === true,
    status: typeof raw.status === "string" ? raw.status : undefined,
    currentTier: inferredTier,
    billingInterval:
      raw.billingInterval === "monthly" || raw.billingInterval === "annual"
        ? raw.billingInterval
        : undefined,
    currentPeriodEnd:
      typeof raw.currentPeriodEnd === "string"
        ? raw.currentPeriodEnd
        : undefined,
    seatQuantity:
      typeof raw.seatQuantity === "number" ? raw.seatQuantity : undefined,
    legacyPricing: raw.legacyPricing === true ? true : undefined,
    pendingTierChange: pendingTier
      ? {
          tier: pendingTier,
          billingInterval:
            pendingTierValue?.billingInterval === "monthly" ||
            pendingTierValue?.billingInterval === "annual"
              ? pendingTierValue.billingInterval
              : undefined,
          effectiveAt:
            typeof pendingTierValue?.effectiveAt === "string"
              ? pendingTierValue.effectiveAt
              : undefined,
          direction:
            pendingTierValue?.direction === "upgrade" ||
            pendingTierValue?.direction === "downgrade"
              ? pendingTierValue.direction
              : undefined,
        }
      : null,
  };
}

export function createDefaultBillingStatus(
  overrides: Partial<BillingStatus> = {}
): BillingStatus {
  return normalizeBillingStatus({
    subscribed: false,
    currentTier: "starter",
    pendingTierChange: null,
    ...overrides,
  });
}

export function createDefaultBillingEntitlement(
  overrides: Partial<BillingEntitlement> = {}
): BillingEntitlement {
  const usagePeriod = getUtcMonthBoundaries();
  const currentTier = normalizeBillingTier(overrides.currentTier) ?? "starter";
  const billingTeamSize = clampCount(
    overrides.billingTeamSize ?? overrides.memberCount ?? 0
  );
  const acceptedMemberCount = clampCount(
    overrides.acceptedMemberCount ?? overrides.memberCount ?? billingTeamSize
  );
  const pendingInviteCount = clampCount(
    overrides.pendingInviteCount ?? billingTeamSize - acceptedMemberCount
  );
  const requiredTier =
    normalizeBillingTier(overrides.requiredTier) ??
    getBillingTierForTeamSize(billingTeamSize);

  return {
    subscribed: overrides.subscribed === true,
    currentTier,
    requiredTier,
    memberCount: clampCount(overrides.memberCount ?? acceptedMemberCount),
    billingTeamSize,
    acceptedMemberCount,
    pendingInviteCount,
    usagePeriod: overrides.usagePeriod ?? usagePeriod,
    freeQuota: overrides.freeQuota ?? DEFAULT_FREE_QUOTA,
    usage: overrides.usage ?? { meetingsUsed: 0, aiActionsUsed: 0 },
    seats: overrides.seats,
    gates: overrides.gates ?? {
      canRecord: false,
      canUseAI: false,
      canUsePremiumIntegrations: false,
      reason: "ENTITLEMENT_UNAVAILABLE",
    },
    requiresPlanUpgrade:
      overrides.requiresPlanUpgrade ??
      !isBillingTierSufficient(currentTier, requiredTier),
    requiresSubscription:
      overrides.requiresSubscription ??
      overrides.requiresPlanUpgrade ??
      !isBillingTierSufficient(currentTier, requiredTier),
  };
}

export function normalizeBillingEntitlement(
  raw: Partial<BillingEntitlement> & Record<string, unknown>
): BillingEntitlement {
  const memberCount = clampCount(raw.memberCount);
  const acceptedMemberCount = clampCount(
    raw.acceptedMemberCount ?? memberCount
  );
  const pendingInviteCount = clampCount(raw.pendingInviteCount);
  const billingTeamSize = clampCount(
    raw.billingTeamSize ?? acceptedMemberCount + pendingInviteCount
  );
  const currentTier =
    normalizeBillingTier(raw.currentTier) ??
    (raw.subscribed === true ? "teams" : "starter");
  const requiredTier =
    normalizeBillingTier(raw.requiredTier) ??
    getBillingTierForTeamSize(billingTeamSize);

  return createDefaultBillingEntitlement({
    ...raw,
    subscribed: raw.subscribed === true,
    currentTier,
    requiredTier,
    memberCount: memberCount || acceptedMemberCount,
    billingTeamSize,
    acceptedMemberCount,
    pendingInviteCount,
    usagePeriod:
      raw.usagePeriod &&
      typeof raw.usagePeriod.periodStart === "string" &&
      typeof raw.usagePeriod.periodEnd === "string"
        ? raw.usagePeriod
        : undefined,
    freeQuota:
      raw.freeQuota &&
      typeof raw.freeQuota.meetingsLimit === "number" &&
      typeof raw.freeQuota.aiActionsLimit === "number"
        ? raw.freeQuota
        : undefined,
    usage:
      raw.usage &&
      typeof raw.usage.meetingsUsed === "number" &&
      typeof raw.usage.aiActionsUsed === "number"
        ? raw.usage
        : undefined,
    seats:
      raw.seats &&
      typeof raw.seats.purchased === "number" &&
      typeof raw.seats.reserved === "number" &&
      typeof raw.seats.minimum === "number"
        ? raw.seats
        : undefined,
    gates:
      raw.gates &&
      typeof raw.gates.canRecord === "boolean" &&
      typeof raw.gates.canUseAI === "boolean" &&
      typeof raw.gates.canUsePremiumIntegrations === "boolean"
        ? {
            ...raw.gates,
            reason: normalizeBillingGateReason(raw.gates.reason),
          }
        : undefined,
    requiresPlanUpgrade:
      typeof raw.requiresPlanUpgrade === "boolean"
        ? raw.requiresPlanUpgrade
        : typeof raw.requiresSubscription === "boolean"
          ? raw.requiresSubscription
          : !isBillingTierSufficient(currentTier, requiredTier),
    requiresSubscription:
      typeof raw.requiresSubscription === "boolean"
        ? raw.requiresSubscription
        : undefined,
  });
}

export function normalizeTeamBillingError(
  raw: unknown
): TeamBillingError | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }

  const value = raw as Record<string, unknown>;
  const nestedError =
    value.error && typeof value.error === "object"
      ? (value.error as Record<string, unknown>)
      : null;
  const details =
    value.details && typeof value.details === "object"
      ? (value.details as Record<string, unknown>)
      : nestedError?.details && typeof nestedError.details === "object"
        ? (nestedError.details as Record<string, unknown>)
        : null;
  const code =
    typeof value.code === "string"
      ? value.code
      : typeof nestedError?.code === "string"
        ? nestedError.code
        : null;
  const message =
    typeof value.message === "string"
      ? value.message
      : typeof nestedError?.message === "string"
        ? nestedError.message
        : null;

  if (!code || !message) {
    return null;
  }

  return {
    code,
    message,
    requiredTier:
      normalizeBillingTier(value.requiredTier) ??
      normalizeBillingTier(details?.requiredTier) ??
      undefined,
    billingTeamSize: clampCount(
      value.billingTeamSize ?? details?.billingTeamSize
    ),
  };
}
