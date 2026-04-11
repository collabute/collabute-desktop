import { describe, expect, it } from "bun:test";
import {
  compareBillingTiers,
  createDefaultBillingEntitlement,
  getBillingTierForTeamSize,
  isBillingEntitlementUnavailable,
  normalizeBillingEntitlement,
  normalizeTeamBillingError,
  normalizeBillingStatus,
} from "./billing";

describe("billing helpers", () => {
  it("maps reserved team size into the correct tier", () => {
    expect(getBillingTierForTeamSize(1)).toBe("free");
    expect(getBillingTierForTeamSize(2)).toBe("small_teams");
    expect(getBillingTierForTeamSize(4)).toBe("small_teams");
    expect(getBillingTierForTeamSize(5)).toBe("big_teams");
  });

  it("compares billing tiers in ascending order", () => {
    expect(compareBillingTiers("free", "small_teams")).toBeLessThan(0);
    expect(compareBillingTiers("big_teams", "small_teams")).toBeGreaterThan(0);
    expect(compareBillingTiers("small_teams", "small_teams")).toBe(0);
  });

  it("normalizes entitlement payloads into the tiered contract", () => {
    const entitlement = normalizeBillingEntitlement({
      subscribed: true,
      memberCount: 3,
      billingTeamSize: 5,
      pendingInviteCount: 2,
      gates: {
        canRecord: true,
        canUseAI: true,
        canUsePremiumIntegrations: true,
        reason: undefined,
      },
      usage: {
        meetingsUsed: 0,
        aiActionsUsed: 0,
      },
      freeQuota: {
        meetingsLimit: 10,
        aiActionsLimit: 100,
      },
    });

    expect(entitlement.currentTier).toBe("big_teams");
    expect(entitlement.requiredTier).toBe("big_teams");
    expect(entitlement.acceptedMemberCount).toBe(3);
    expect(entitlement.pendingInviteCount).toBe(2);
    expect(entitlement.requiresPlanUpgrade).toBe(false);
  });

  it("normalizes status payloads with scheduled tier changes", () => {
    const status = normalizeBillingStatus({
      subscribed: true,
      currentTier: "big_teams",
      status: "active",
      pendingTierChange: {
        tier: "small_teams",
        billingInterval: "annual",
        direction: "downgrade",
        effectiveAt: "2026-05-01T00:00:00.000Z",
      },
    });

    expect(status.currentTier).toBe("big_teams");
    expect(status.pendingTierChange?.tier).toBe("small_teams");
    expect(status.pendingTierChange?.billingInterval).toBe("annual");
    expect(status.pendingTierChange?.direction).toBe("downgrade");
  });

  it("normalizes nested gateway billing errors", () => {
    const billingError = normalizeTeamBillingError({
      error: {
        code: "PLAN_UPGRADE_REQUIRED",
        message: "Small Teams billing is required for 2 reserved members.",
        details: {
          requiredTier: "small_teams",
          billingTeamSize: 2,
        },
      },
    });

    expect(billingError).toEqual({
      code: "PLAN_UPGRADE_REQUIRED",
      message: "Small Teams billing is required for 2 reserved members.",
      requiredTier: "small_teams",
      billingTeamSize: 2,
    });
  });

  it("detects unavailable entitlement fallbacks", () => {
    expect(
      isBillingEntitlementUnavailable(
        createDefaultBillingEntitlement({
          gates: {
            canRecord: false,
            canUseAI: false,
            canUsePremiumIntegrations: false,
            reason: "OFFLINE",
          },
        })
      )
    ).toBe(true);

    expect(
      isBillingEntitlementUnavailable(
        createDefaultBillingEntitlement({
          gates: {
            canRecord: true,
            canUseAI: true,
            canUsePremiumIntegrations: true,
            reason: "FREE_QUOTA_EXCEEDED",
          },
        })
      )
    ).toBe(false);
  });
});
