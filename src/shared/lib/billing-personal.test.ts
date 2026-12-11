import { describe, expect, it } from "bun:test";
import {
  canStartPersonalTrial,
  ENTERPRISE_CONTACT_URL,
  getNextPersonalTier,
  getObveeSecondsLeft,
  getPersonalTierForGate,
  normalizeBillingEntitlement,
  normalizePersonalEntitlement,
  PERSONAL_TIERS,
  PLANS,
} from "./billing";

const PRO_PAYLOAD = {
  billingModel: "personal_v2",
  tier: "pro",
  status: "active",
  currentPeriodEnd: "2026-12-01T00:00:00.000Z",
  cancelAtPeriodEnd: false,
  compUntil: null,
  liteMigratedAt: null,
  trial: {
    available: false,
    active: false,
    endsAt: null,
    priceCents: 200,
    days: 7,
    eligibleTiers: ["pro"],
  },
  usagePeriod: {
    start: "2026-11-01T00:00:00.000Z",
    end: "2026-12-01T00:00:00.000Z",
  },
  meetings: { included: null, used: 12 },
  obvee: { includedSeconds: 6000, usedSeconds: 1200, creditSeconds: 600 },
  aiActions: { included: null, used: 40 },
  gates: {
    canDictate: true,
    canTranscribeMeetings: true,
    canUseObvee: true,
    canUseAI: true,
    canUsePremiumIntegrations: true,
  },
};

describe("PLANS", () => {
  it("matches the published Free / Pro / Enterprise lineup", () => {
    expect(PERSONAL_TIERS).toEqual(["free", "pro", "enterprise"]);
    expect(ENTERPRISE_CONTACT_URL).toBe(
      "https://collabute.ai/support?type=enterprise"
    );
    expect(PLANS.free).toMatchObject({
      monthlyPriceUsd: 0,
      meetingsPerMonth: 0,
      obveeMinutesPerMonth: 0,
      canBuyCredits: false,
      hasTrial: false,
    });
    expect(PLANS.pro).toMatchObject({
      monthlyPriceUsd: 29,
      meetingsPerMonth: null,
      obveeMinutesPerMonth: 100,
      canBuyCredits: true,
      hasTrial: true,
    });
    expect(PLANS.enterprise).toMatchObject({
      monthlyPriceUsd: null,
      meetingsPerMonth: null,
      obveeMinutesPerMonth: 200,
      canBuyCredits: true,
      hasTrial: false,
      isCustom: true,
    });
  });
});

describe("normalizeBillingEntitlement with personal_v2", () => {
  it("keeps the personal block and maps compatibility fields", () => {
    const entitlement = normalizeBillingEntitlement(PRO_PAYLOAD);

    expect(entitlement.personal?.tier).toBe("pro");
    expect(entitlement.personal?.meetings).toEqual({
      included: null,
      used: 12,
    });
    expect(entitlement.personal?.obvee).toEqual({
      includedSeconds: 6000,
      usedSeconds: 1200,
      creditSeconds: 600,
    });
    // Existing readers (record/AI gates, integrations) keep working.
    expect(entitlement.subscribed).toBe(true);
    expect(entitlement.currentTier).toBe("teams");
    expect(entitlement.gates).toEqual({
      canRecord: true,
      canUseAI: true,
      canUsePremiumIntegrations: true,
      reason: undefined,
    });
    expect(entitlement.usage).toEqual({ meetingsUsed: 12, aiActionsUsed: 40 });
    expect(entitlement.usagePeriod).toEqual({
      periodStart: "2026-11-01T00:00:00.000Z",
      periodEnd: "2026-12-01T00:00:00.000Z",
    });
    // One person, no seats, never a team-size upgrade.
    expect(entitlement.billingTeamSize).toBe(1);
    expect(entitlement.seats).toBeUndefined();
    expect(entitlement.requiresPlanUpgrade).toBe(false);
  });

  it("gates recording on Free without asking for a team plan", () => {
    const entitlement = normalizeBillingEntitlement({
      billingModel: "personal_v2",
      tier: "free",
      liteMigratedAt: "2026-12-10T12:00:00.000Z",
      meetings: { included: 0, used: 0 },
      obvee: { includedSeconds: 0, usedSeconds: 0, creditSeconds: 0 },
      gates: {
        canDictate: true,
        canTranscribeMeetings: false,
        canUseObvee: false,
        canUseAI: true,
        canUsePremiumIntegrations: false,
        reason: "PLAN_REQUIRED_PRO",
      },
    });

    expect(entitlement.currentTier).toBe("starter");
    expect(entitlement.subscribed).toBe(false);
    expect(entitlement.gates.canRecord).toBe(false);
    expect(entitlement.gates.reason).toBe("PLAN_REQUIRED_PRO");
    expect(entitlement.requiresPlanUpgrade).toBe(false);
    expect(entitlement.personal?.gates.canDictate).toBe(true);
    expect(entitlement.personal?.liteMigratedAt).toBe(
      "2026-12-10T12:00:00.000Z"
    );
  });

  it("leaves legacy payloads without a personal block", () => {
    const entitlement = normalizeBillingEntitlement({
      subscribed: true,
      memberCount: 3,
    });
    expect(entitlement.personal).toBeUndefined();
    expect(entitlement.currentTier).toBe("teams");
  });
});

describe("normalizePersonalEntitlement", () => {
  it("fills gaps from the plan and never blocks dictation", () => {
    const personal = normalizePersonalEntitlement({
      billingModel: "personal_v2",
      tier: "enterprise",
    });
    expect(personal.meetings.included).toBeNull();
    expect(personal.obvee.includedSeconds).toBe(200 * 60);
    expect(personal.gates.canDictate).toBe(true);
    expect(personal.liteMigratedAt).toBeNull();
    expect(personal.trial).toMatchObject({
      available: false,
      priceCents: 200,
      days: 7,
      eligibleTiers: ["pro"],
    });
  });

  it("maps legacy lite and ultra tiers defensively", () => {
    expect(normalizePersonalEntitlement({ tier: "lite" }).tier).toBe("free");
    expect(normalizePersonalEntitlement({ tier: "ultra" }).tier).toBe("pro");
  });

  it("treats an unknown tier as Free and clamps bad numbers", () => {
    const personal = normalizePersonalEntitlement({
      tier: "teams",
      meetings: { included: -3, used: Number.NaN },
    });
    expect(personal.tier).toBe("free");
    expect(personal.meetings).toEqual({ included: 0, used: 0 });
  });
});

describe("personal plan helpers", () => {
  const personal = normalizePersonalEntitlement(PRO_PAYLOAD);

  it("orders self-serve plans without steering Pro into Enterprise checkout", () => {
    expect(getNextPersonalTier("free")).toBe("pro");
    expect(getNextPersonalTier("pro")).toBeNull();
    expect(getNextPersonalTier("enterprise")).toBeNull();
  });

  it("points each gate at the plan that helps", () => {
    expect(getPersonalTierForGate("PLAN_REQUIRED_LITE", "free")).toBe("pro");
    expect(getPersonalTierForGate("PLAN_REQUIRED_PRO", "free")).toBe("pro");
    expect(getPersonalTierForGate("MEETING_LIMIT_REACHED", "free")).toBe("pro");
    expect(getPersonalTierForGate("MEETING_LIMIT_REACHED", "pro")).toBeNull();
    expect(getPersonalTierForGate("OBVEE_MINUTES_EXHAUSTED", "free")).toBe(
      "pro"
    );
    expect(getPersonalTierForGate("OBVEE_MINUTES_EXHAUSTED", "pro")).toBeNull();
    expect(
      getPersonalTierForGate("OBVEE_MINUTES_EXHAUSTED", "enterprise")
    ).toBeNull();
    expect(getPersonalTierForGate("FREE_QUOTA_EXCEEDED", "free")).toBe("pro");
    expect(getPersonalTierForGate(undefined, "free", "pro")).toBe("pro");
    expect(getPersonalTierForGate(undefined, "free", "lite")).toBe("pro");
    expect(getPersonalTierForGate("PLAN_REQUIRED_PRO", "pro")).toBeNull();
    expect(getPersonalTierForGate("PLAN_REQUIRED_PRO", "enterprise")).toBeNull();
  });

  it("offers the trial only on Pro when the gateway allows it", () => {
    const free = normalizePersonalEntitlement({
      tier: "free",
      trial: { available: true, eligibleTiers: ["pro"] },
    });
    expect(canStartPersonalTrial(free, "free")).toBe(false);
    expect(canStartPersonalTrial(free, "pro")).toBe(true);
    expect(canStartPersonalTrial(free, "enterprise")).toBe(false);
    expect(canStartPersonalTrial(personal, "pro")).toBe(false);
  });

  it("adds included minutes left and credits", () => {
    expect(getObveeSecondsLeft(personal)).toBe(6000 - 1200 + 600);
  });
});
