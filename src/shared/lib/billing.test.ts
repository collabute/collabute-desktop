import { describe, expect, it } from "bun:test";
import {
  compareBillingTiers,
  createDefaultBillingEntitlement,
  getBillableSeats,
  getBillingTierForTeamSize,
  isBillingEntitlementUnavailable,
  normalizeBillingEntitlement,
  normalizeTeamBillingError,
  normalizeBillingStatus,
} from "./billing";

describe("billing helpers", () => {
  it("only requires a paid tier at two or more seats; never forces Business", () => {
    expect(getBillingTierForTeamSize(1)).toBe("starter");
    expect(getBillingTierForTeamSize(2)).toBe("teams");
    expect(getBillingTierForTeamSize(4)).toBe("teams");
    expect(getBillingTierForTeamSize(50)).toBe("teams");
  });

  it("bills the larger of reserved seats and the tier minimum", () => {
    expect(getBillableSeats("teams", 0)).toBe(1);
    expect(getBillableSeats("teams", 3)).toBe(3);
    expect(getBillableSeats("businesses", 2)).toBe(5);
    expect(getBillableSeats("businesses", 9)).toBe(9);
  });

  it("compares billing tiers in ascending order", () => {
    expect(compareBillingTiers("starter", "teams")).toBeLessThan(0);
    expect(compareBillingTiers("businesses", "teams")).toBeGreaterThan(0);
    expect(compareBillingTiers("teams", "teams")).toBe(0);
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

    // Per-seat: a paid workspace of any size is Pro unless the API says otherwise.
    expect(entitlement.currentTier).toBe("teams");
    expect(entitlement.requiredTier).toBe("teams");
    expect(entitlement.acceptedMemberCount).toBe(3);
    expect(entitlement.pendingInviteCount).toBe(2);
    expect(entitlement.requiresPlanUpgrade).toBe(false);
  });

  it("normalizes status payloads with scheduled tier changes", () => {
    const status = normalizeBillingStatus({
      subscribed: true,
      currentTier: "businesses",
      status: "active",
      pendingTierChange: {
        tier: "teams",
        billingInterval: "annual",
        direction: "downgrade",
        effectiveAt: "2026-05-01T00:00:00.000Z",
      },
    });

    expect(status.currentTier).toBe("businesses");
    expect(status.pendingTierChange?.tier).toBe("teams");
    expect(status.pendingTierChange?.billingInterval).toBe("annual");
    expect(status.pendingTierChange?.direction).toBe("downgrade");
  });

  it("normalizes legacy gateway tier names", () => {
    const status = normalizeBillingStatus({
      subscribed: true,
      currentTier: "big_teams",
      pendingTierChange: {
        tier: "small_teams",
      },
    });

    expect(status.currentTier).toBe("businesses");
    expect(status.pendingTierChange?.tier).toBe("teams");

    const entitlement = normalizeBillingEntitlement({
      subscribed: false,
      currentTier: "free",
      requiredTier: "small_teams",
      billingTeamSize: 2,
      gates: {
        canRecord: false,
        canUseAI: false,
        canUsePremiumIntegrations: false,
        reason: "SMALL_TEAMS_PLAN_REQUIRED",
      },
    });

    expect(entitlement.currentTier).toBe("starter");
    expect(entitlement.requiredTier).toBe("teams");
    expect(entitlement.gates.reason).toBe("TEAMS_PLAN_REQUIRED");
  });

  it("normalizes nested gateway billing errors", () => {
    const billingError = normalizeTeamBillingError({
      error: {
        code: "PLAN_UPGRADE_REQUIRED",
        message: "Free workspaces have one seat. Upgrade to Pro to add 1 more.",
        details: {
          requiredTier: "teams",
          billingTeamSize: 2,
        },
      },
    });

    expect(billingError).toEqual({
      code: "PLAN_UPGRADE_REQUIRED",
      message: "Free workspaces have one seat. Upgrade to Pro to add 1 more.",
      requiredTier: "teams",
      billingTeamSize: 2,
    });
  });

  it("normalizes legacy gateway billing errors", () => {
    const billingError = normalizeTeamBillingError({
      code: "PLAN_UPGRADE_REQUIRED",
      message: "Free workspaces have one seat. Upgrade to Pro to add 1 more.",
      requiredTier: "small_teams",
      billingTeamSize: 2,
    });

    expect(billingError).toEqual({
      code: "PLAN_UPGRADE_REQUIRED",
      message: "Free workspaces have one seat. Upgrade to Pro to add 1 more.",
      requiredTier: "teams",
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
