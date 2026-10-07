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

    expect(headline.title).toBe("Premium connectors are a paid feature");
    expect(headline.description).toContain("with the Pro plan");
  });

  it("explains the monthly dictation limit", () => {
    const headline = getPaywallHeadline({
      reason: "DICTATION_QUOTA_EXCEEDED",
      requiredTier: "teams",
      variant: "upgrade",
    });

    expect(headline.title).toBe("You've used this month's dictation");
    expect(headline.description).toContain("2,000");
    expect(headline.description).toContain("Pro and Business");
  });

  it("falls back to a tier-labelled generic headline", () => {
    const headline = getPaywallHeadline({
      reason: "TEAMS_PLAN_REQUIRED",
      requiredTier: "teams",
      variant: "upgrade",
    });

    expect(headline.title).toBe("This feature needs the Pro plan");
  });
});

describe("plan pricing", () => {
  it("shows the effective monthly price for annual billing", () => {
    expect(getPlanPriceParts("teams", "annual")).toEqual({
      amount: "$16.58",
      cadence: "/seat/month",
      note: "$199 per seat, billed yearly",
    });
    expect(getPlanPriceParts("businesses", "annual")).toEqual({
      amount: "$24.92",
      cadence: "/seat/month",
      note: "$299 per seat, billed yearly",
    });
    expect(getPlanPriceParts("businesses", "monthly")).toEqual({
      amount: "$36",
      cadence: "/seat/month",
      note: "per seat, billed monthly",
    });
  });

  it("computes annual savings from the price table", () => {
    expect(getAnnualSavingsLabel("teams")).toBe("Save 31%");
    expect(getAnnualSavingsLabel("businesses")).toBe("Save 31%");
  });
});

describe("PAYWALL_PLANS", () => {
  it("lists all three tiers in ascending order", () => {
    expect(PAYWALL_PLANS.map((plan) => plan.tier)).toEqual([
      "starter",
      "teams",
      "businesses",
    ]);
  });
});
