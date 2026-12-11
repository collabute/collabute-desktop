import type {
  BillingEntitlement,
  BillingInterval,
  BillingStatus,
  BillingTier,
  PersonalBillingEntitlement,
  PersonalBillingTier,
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
    ...(overrides.personal ? { personal: overrides.personal } : {}),
  };
}

export function normalizeBillingEntitlement(
  raw: Partial<BillingEntitlement> & Record<string, unknown>
): BillingEntitlement {
  if (raw.billingModel === PERSONAL_BILLING_MODEL) {
    return toCompatibleBillingEntitlement(normalizePersonalEntitlement(raw));
  }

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

  // A legacy payload never switches the UI to personal plans.
  const { personal: _ignoredPersonal, ...legacy } = raw;
  return createDefaultBillingEntitlement({
    ...legacy,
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

// ============================================
// Per-user plans (gateway billingModel "personal_v2")
// ============================================

export const PERSONAL_BILLING_MODEL = "personal_v2";

export const ENTERPRISE_CONTACT_URL =
  "https://collabute.ai/support?type=enterprise";

export interface PersonalPlan {
  tier: PersonalBillingTier;
  /** Product name. "Free" is translated at render time; the rest stay as is. */
  name: string;
  /** Flat price in USD per month, or null for custom pricing (Enterprise). */
  monthlyPriceUsd: number | null;
  /** Meetings transcribed a month: null is unlimited, 0 is none. */
  meetingsPerMonth: number | null;
  /** Obvee (voice assistant, double-tap ⌘) minutes included a month. */
  obveeMinutesPerMonth: number;
  /** Can top up Obvee minutes with credit packs. */
  canBuyCredits: boolean;
  /** Offers the paid trial (TRIAL below) when the gateway says it's available. */
  hasTrial: boolean;
  /** Custom sales-assisted plan (not self-serve checkoutable). */
  isCustom?: boolean;
}

/**
 * The per-user plans. Keep in sync with the gateway's Stripe products and
 * collabute.ai/pricing. Flow dictation is unlimited on every plan.
 */
export const PLANS: Record<PersonalBillingTier, PersonalPlan> = {
  free: {
    tier: "free",
    name: "Free",
    monthlyPriceUsd: 0,
    meetingsPerMonth: 0,
    obveeMinutesPerMonth: 0,
    canBuyCredits: false,
    hasTrial: false,
  },
  pro: {
    tier: "pro",
    name: "Pro",
    monthlyPriceUsd: 29,
    meetingsPerMonth: null,
    obveeMinutesPerMonth: 100,
    canBuyCredits: true,
    hasTrial: true,
  },
  enterprise: {
    tier: "enterprise",
    name: "Enterprise",
    monthlyPriceUsd: null,
    meetingsPerMonth: null,
    obveeMinutesPerMonth: 200,
    canBuyCredits: true,
    hasTrial: false,
    isCustom: true,
  },
};

export const PERSONAL_TIERS: readonly PersonalBillingTier[] = [
  "free",
  "pro",
  "enterprise",
];

/** The paid trial: $2 for 7 days on Pro. */
export const PERSONAL_TRIAL = { priceCents: 200, days: 7 } as const;

/** One Obvee credit pack: $5 for 10 minutes, used after included minutes, never expires. */
export const OBVEE_CREDIT_PACK = { priceUsd: 5, minutes: 10 } as const;
/** Pack counts offered in the app (10, 30 and 60 minutes). */
export const OBVEE_CREDIT_PACK_CHOICES = [1, 3, 6] as const;
/** The gateway accepts 1 to 20 packs per checkout. */
export const OBVEE_CREDIT_PACKS_MAX = 20;

export function isPersonalBillingTier(
  value: unknown
): value is PersonalBillingTier {
  return value === "free" || value === "pro" || value === "enterprise";
}

function normalizePersonalTier(value: unknown): PersonalBillingTier {
  if (isPersonalBillingTier(value)) return value;
  if (value === "ultra") return "pro";
  if (value === "lite") return "free";
  return "free";
}

export function comparePersonalTiers(
  left: PersonalBillingTier,
  right: PersonalBillingTier
): number {
  return PERSONAL_TIERS.indexOf(left) - PERSONAL_TIERS.indexOf(right);
}

/** The next self-serve plan up, or null on Pro and Enterprise. */
export function getNextPersonalTier(
  tier: PersonalBillingTier
): PersonalBillingTier | null {
  return tier === "free" ? "pro" : null;
}

/**
 * The plan a gate reason points at, given the current plan. null when no
 * higher self-serve plan helps (e.g. Pro out of Obvee minutes: credits only).
 */
export function getPersonalTierForGate(
  reason: string | undefined,
  current: PersonalBillingTier,
  requiredTier?: string
): PersonalBillingTier | null {
  const above = (tier: PersonalBillingTier | null) =>
    tier && comparePersonalTiers(tier, current) > 0 ? tier : null;
  if (requiredTier === "lite" || requiredTier === "ultra") {
    return above("pro");
  }
  if (isPersonalBillingTier(requiredTier)) return above(requiredTier);
  switch (reason) {
    case "PLAN_REQUIRED_LITE":
    case "PLAN_REQUIRED_PRO":
      return above("pro");
    case "OBVEE_MINUTES_EXHAUSTED":
    case "MEETING_LIMIT_REACHED":
    case "FREE_QUOTA_EXCEEDED":
      return current === "free" ? "pro" : null;
    default:
      return null;
  }
}

export function canStartPersonalTrial(
  personal: PersonalBillingEntitlement,
  tier: PersonalBillingTier
): boolean {
  return (
    personal.trial.available &&
    PLANS[tier].hasTrial &&
    personal.trial.eligibleTiers.includes(tier)
  );
}

/** Obvee seconds still available: included left this period plus credits. */
export function getObveeSecondsLeft(
  personal: PersonalBillingEntitlement
): number {
  const includedLeft = Math.max(
    0,
    personal.obvee.includedSeconds - personal.obvee.usedSeconds
  );
  return includedLeft + personal.obvee.creditSeconds;
}

function readString(value: unknown): string | null {
  return typeof value === "string" && value ? value : null;
}

function readRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** `included: null` is unlimited; a missing value falls back to the plan's. */
function readIncluded(value: unknown, fallback: number | null): number | null {
  if (value === null) return null;
  if (typeof value === "number" && Number.isFinite(value)) {
    return clampCount(value);
  }
  return fallback;
}

export function normalizePersonalEntitlement(
  raw: Record<string, unknown>
): PersonalBillingEntitlement {
  const tier = normalizePersonalTier(raw.tier);
  const plan = PLANS[tier];
  const trial = readRecord(raw.trial);
  const usagePeriod = readRecord(raw.usagePeriod);
  const fallbackPeriod = getUtcMonthBoundaries();
  const meetings = readRecord(raw.meetings);
  const obvee = readRecord(raw.obvee);
  const aiActions = readRecord(raw.aiActions);
  const gates = readRecord(raw.gates);
  const readGate = (key: string, fallback: boolean) =>
    typeof gates[key] === "boolean" ? (gates[key] as boolean) : fallback;
  const eligibleTiers = Array.isArray(trial.eligibleTiers)
    ? trial.eligibleTiers.filter(isPersonalBillingTier)
    : (["pro"] as PersonalBillingTier[]);

  return {
    billingModel: PERSONAL_BILLING_MODEL,
    tier,
    status: readString(raw.status),
    currentPeriodEnd: readString(raw.currentPeriodEnd),
    cancelAtPeriodEnd: raw.cancelAtPeriodEnd === true,
    compUntil: readString(raw.compUntil),
    liteMigratedAt: readString(raw.liteMigratedAt),
    trial: {
      available: trial.available === true,
      active: trial.active === true,
      endsAt: readString(trial.endsAt),
      priceCents:
        typeof trial.priceCents === "number"
          ? clampCount(trial.priceCents)
          : PERSONAL_TRIAL.priceCents,
      days:
        typeof trial.days === "number"
          ? clampCount(trial.days)
          : PERSONAL_TRIAL.days,
      eligibleTiers,
    },
    usagePeriod: {
      start: readString(usagePeriod.start) ?? fallbackPeriod.periodStart,
      end: readString(usagePeriod.end) ?? fallbackPeriod.periodEnd,
    },
    meetings: {
      included: readIncluded(meetings.included, plan.meetingsPerMonth),
      used: clampCount(meetings.used),
    },
    obvee: {
      includedSeconds:
        typeof obvee.includedSeconds === "number"
          ? clampCount(obvee.includedSeconds)
          : plan.obveeMinutesPerMonth * 60,
      usedSeconds: clampCount(obvee.usedSeconds),
      creditSeconds: clampCount(obvee.creditSeconds),
    },
    aiActions: {
      included: readIncluded(aiActions.included, null),
      used: clampCount(aiActions.used),
    },
    gates: {
      // Flow dictation is never blocked on any plan.
      canDictate: readGate("canDictate", true),
      canTranscribeMeetings: readGate(
        "canTranscribeMeetings",
        plan.meetingsPerMonth !== 0
      ),
      canUseObvee: readGate("canUseObvee", plan.obveeMinutesPerMonth > 0),
      canUseAI: readGate("canUseAI", true),
      canUsePremiumIntegrations: readGate("canUsePremiumIntegrations", false),
      reason: readString(gates.reason) ?? undefined,
    },
  };
}

const COMPAT_TIER: Record<PersonalBillingTier, BillingTier> = {
  free: "starter",
  pro: "teams",
  enterprise: "businesses",
};

/**
 * Today's entitlement shape for a personal_v2 payload, so existing readers
 * (record and AI gates, integrations, team settings) keep working. There are
 * no seats: every account is one person on its own plan.
 */
export function toCompatibleBillingEntitlement(
  personal: PersonalBillingEntitlement
): BillingEntitlement {
  const currentTier = COMPAT_TIER[personal.tier];
  const reason = personal.gates.reason;
  const requiredTier =
    reason === "PLAN_REQUIRED_LITE" || reason === "PLAN_REQUIRED_PRO"
      ? compareBillingTiers(currentTier, "teams") >= 0
        ? currentTier
        : "teams"
      : currentTier;

  return createDefaultBillingEntitlement({
    subscribed: personal.tier !== "free",
    currentTier,
    requiredTier,
    memberCount: 1,
    billingTeamSize: 1,
    acceptedMemberCount: 1,
    pendingInviteCount: 0,
    usagePeriod: {
      periodStart: personal.usagePeriod.start,
      periodEnd: personal.usagePeriod.end,
    },
    freeQuota: {
      meetingsLimit: personal.meetings.included ?? 0,
      aiActionsLimit: personal.aiActions.included ?? 0,
    },
    usage: {
      meetingsUsed: personal.meetings.used,
      aiActionsUsed: personal.aiActions.used,
    },
    gates: {
      canRecord: personal.gates.canTranscribeMeetings,
      canUseAI: personal.gates.canUseAI,
      canUsePremiumIntegrations: personal.gates.canUsePremiumIntegrations,
      reason,
    },
    requiresPlanUpgrade: false,
    requiresSubscription: false,
    personal,
  });
}

/**
 * Gate codes only the personal_v2 gateway sends. Main-process paths that
 * used to show the gateway's text forward these as codes instead, so legacy
 * workspaces see exactly what they did before.
 */
export const PERSONAL_GATE_CODES: ReadonlySet<string> = new Set([
  "PLAN_REQUIRED_LITE",
  "PLAN_REQUIRED_PRO",
  "MEETING_LIMIT_REACHED",
  "OBVEE_MINUTES_EXHAUSTED",
]);
