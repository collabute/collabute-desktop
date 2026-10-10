import { describe, expect, it } from "bun:test";
import {
  getAnnualSavingsLabel,
  getPaywallHeadline,
  getPlanPriceParts,
  PAYWALL_PLANS,
} from "./paywall-copy";

describe("getPaywallHeadline", () => {
  it("uses the past-due copy regardless of reason", () => {
    const headline = getPaywallHeadline({
      reason: "PAST_DUE",
      requiredTier: "teams",
      variant: "past_due",
    });

    expect(headline.title).toContain("past due");
  });

  it("explains premium integration gates", () => {
    const headline = getPaywallHeadline({
      reason: "PREMIUM_FEATURE_REQUIRES_PAID_PLAN",
      requiredTier: "teams",
      variant: "upgrade",
    });

    expect(headline.title).toBe("Premium connectors are a paid feature.");
    expect(headline.description).toContain("with the Pro plan");
  });

  it("explains the monthly dictation limit", () => {
    const headline = getPaywallHeadline({
      reason: "DICTATION_QUOTA_EXCEEDED",
      requiredTier: "teams",
      variant: "upgrade",
    });

    expect(headline.title).toBe("You've used this month's dictation.");
    expect(headline.description).toContain("2,000");
    expect(headline.description).toContain("Pro and Business");
  });

  it("falls back to a tier-labelled generic headline", () => {
    const headline = getPaywallHeadline({
      reason: "TEAMS_PLAN_REQUIRED",
      requiredTier: "teams",
      variant: "upgrade",
    });

    expect(headline.title).toBe("This feature needs the Pro plan.");
  });
});

describe("quota headline", () => {
  const entitlement = {
    usage: { meetingsUsed: 30, aiActionsUsed: 12 },
    freeQuota: { meetingsLimit: 30, aiActionsLimit: 100 },
    usagePeriod: {
      periodStart: "2026-10-01T00:00:00.000Z",
      periodEnd: "2026-11-01T12:00:00.000Z",
    },
    billingTeamSize: 1,
  };
  const request = {
    reason: "FREE_QUOTA_EXCEEDED",
    requiredTier: "teams" as const,
    variant: "upgrade" as const,
  };

  it("names the exhausted quota and the reset date", () => {
    const headline = getPaywallHeadline(request, { entitlement });
    expect(headline.eyebrow).toBe("30 of 30 meetings this month");
    expect(headline.turn).toBe("Keep the team on the same page.");
    expect(headline.description).toContain("wait until November 1");
  });

  it("falls back to AI actions, and to no eyebrow without usage", () => {
    expect(
      getPaywallHeadline(request, {
        entitlement: {
          ...entitlement,
          usage: { meetingsUsed: 4, aiActionsUsed: 100 },
        },
      }).eyebrow
    ).toBe("100 of 100 AI actions this month");
    expect(getPaywallHeadline(request).eyebrow).toBeNull();
  });
});

describe("plan pricing", () => {
  it("shows the yearly price with its monthly equivalent", () => {
    expect(getPlanPriceParts("teams", "annual")).toEqual({
      amount: "$199",
      cadence: "/seat/yr",
      note: "About $16.58 a month per seat",
    });
    expect(getPlanPriceParts("businesses", "annual")).toEqual({
      amount: "$299",
      cadence: "/seat/yr",
      note: "About $24.92 a month per seat",
    });
    expect(getPlanPriceParts("businesses", "monthly")).toEqual({
      amount: "$36",
      cadence: "/seat/mo",
      note: "Per seat, billed monthly",
    });
  });

  it("computes annual savings from the price table", () => {
    expect(getAnnualSavingsLabel("teams")).toBe("Save 31%");
    expect(getAnnualSavingsLabel("businesses")).toBe("Save 31%");
  });
});

describe("PAYWALL_PLANS", () => {
  it("lists all three tiers in ascending order with seat marks", () => {
    expect(PAYWALL_PLANS.map((plan) => plan.tier)).toEqual([
      "starter",
      "teams",
      "businesses",
    ]);
    expect(PAYWALL_PLANS.map((plan) => plan.seats)).toEqual([1, 3, 5]);
  });

  // collabute.ai/pricing is the source of truth for plan wording.
  const features = (tier: string) =>
    PAYWALL_PLANS.find((plan) => plan.tier === tier)?.features ?? [];

  it("names integrations the way the website does", () => {
    expect(features("teams")).toContain(
      "Slack, Linear, Jira & Microsoft Teams"
    );
    expect(features("teams")).toContain("Vercel & iMessage");
    expect(features("teams").join(" ")).not.toContain("Sidekick");
  });

  it("states the Free dictation allowance per month", () => {
    expect(features("starter")).toContain("2,000 dictation words a month");
  });

  it("keeps the Business minimum at five seats, as on the website", () => {
    expect(
      PAYWALL_PLANS.find((plan) => plan.tier === "businesses")?.seats
    ).toBe(5);
    expect(
      getPaywallHeadline({
        reason: "BUSINESSES_PLAN_REQUIRED",
        requiredTier: "businesses",
        variant: "upgrade",
      }).description
    ).toContain("5-seat minimum");
  });
});
