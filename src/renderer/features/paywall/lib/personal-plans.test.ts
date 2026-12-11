import { describe, expect, it } from "bun:test";
import { normalizePersonalEntitlement } from "@shared/lib/billing";
import {
  formatMonthlyPrice,
  formatTrialOffer,
  getCreditPackChoice,
  getPersonalPaywallHeadline,
  getPersonalPlanAction,
  getPersonalPlanFeatures,
} from "./personal-plans";

const free = normalizePersonalEntitlement({
  tier: "free",
  trial: { available: true, eligibleTiers: ["pro"] },
  usagePeriod: {
    start: "2026-11-01T00:00:00.000Z",
    end: "2026-12-01T00:00:00.000Z",
  },
});
const pro = normalizePersonalEntitlement({ tier: "pro" });
const enterprise = normalizePersonalEntitlement({ tier: "enterprise" });

const REASONS = [
  "PLAN_REQUIRED_LITE",
  "PLAN_REQUIRED_PRO",
  "MEETING_LIMIT_REACHED",
  "OBVEE_MINUTES_EXHAUSTED",
  "FREE_QUOTA_EXCEEDED",
  "PAST_DUE",
  "PREMIUM_FEATURE_REQUIRES_PAID_PLAN",
];

describe("getPersonalPaywallHeadline", () => {
  it("never mentions seats, teams, workspaces, admins, Lite or Ultra", () => {
    for (const personal of [free, pro, enterprise]) {
      for (const reason of REASONS) {
        const headline = getPersonalPaywallHeadline(reason, personal);
        const text = [
          headline.eyebrow,
          headline.title,
          headline.turn,
          headline.description,
        ].join(" ");
        expect(text).not.toMatch(
          /seat|team|workspace|admin|14-day|\blite\b|\bultra\b/i
        );
      }
    }
  });

  it("names Pro with unlimited meetings for PLAN_REQUIRED_PRO and legacy PLAN_REQUIRED_LITE", () => {
    const proHeadline = getPersonalPaywallHeadline("PLAN_REQUIRED_PRO", free);
    expect(proHeadline.title).toBe("Meetings and Obvee are on Pro.");
    expect(proHeadline.description).toContain("unlimited meetings");
    expect(proHeadline.description).toContain("100 Obvee minutes");

    const legacyHeadline = getPersonalPaywallHeadline(
      "PLAN_REQUIRED_LITE",
      free
    );
    expect(legacyHeadline.title).toBe("Meeting notes are on Pro.");
    expect(legacyHeadline.description).toContain("unlimited meetings");
  });

  it("offers credit top-ups on Pro and Enterprise when Obvee minutes run out", () => {
    const proHeadline = getPersonalPaywallHeadline(
      "OBVEE_MINUTES_EXHAUSTED",
      pro
    );
    expect(proHeadline.description).toContain("Buy more minutes");
    expect(proHeadline.description).not.toContain("move to");

    const enterpriseHeadline = getPersonalPaywallHeadline(
      "OBVEE_MINUTES_EXHAUSTED",
      enterprise
    );
    expect(enterpriseHeadline.description).toContain("Buy more minutes");
    expect(enterpriseHeadline.description).not.toContain("move to");
  });
});

describe("getPersonalPlanAction", () => {
  it("offers the $2 trial on Pro and contact-us on Enterprise from Free", () => {
    expect(getPersonalPlanAction(free, "free")).toEqual({ kind: "current" });
    expect(getPersonalPlanAction(free, "pro")).toEqual({ kind: "trial" });
    expect(getPersonalPlanAction(free, "enterprise")).toEqual({
      kind: "contact",
    });
  });

  it("returns contact-us for Enterprise from Pro and portal change from Enterprise to Pro", () => {
    expect(getPersonalPlanAction(pro, "enterprise")).toEqual({
      kind: "contact",
    });
    expect(getPersonalPlanAction(enterprise, "enterprise")).toEqual({
      kind: "current",
    });
    expect(getPersonalPlanAction(enterprise, "pro")).toEqual({
      kind: "change",
      direction: "downgrade",
    });
    expect(getPersonalPlanAction(pro, "free")).toEqual({ kind: "none" });
  });

  it("skips the trial once it's used", () => {
    const used = normalizePersonalEntitlement({
      tier: "free",
      trial: { available: false },
    });
    expect(getPersonalPlanAction(used, "pro")).toEqual({ kind: "subscribe" });
  });
});

describe("plan copy", () => {
  it("formats monthly prices including Custom for Enterprise", () => {
    expect(formatMonthlyPrice("free")).toBe("$0/month");
    expect(formatMonthlyPrice("pro")).toBe("$29/month");
    expect(formatMonthlyPrice("enterprise")).toBe("Custom");
  });

  it("formats the trial and credit packs", () => {
    expect(formatTrialOffer(free.trial)).toBe("$2 for 7 days");
    expect(getCreditPackChoice(1).label).toBe("10 min · $5");
    expect(getCreditPackChoice(3).label).toBe("30 min · $15");
    expect(getCreditPackChoice(6).label).toBe("60 min · $30");
  });

  it("lists what Free, Pro and Enterprise include", () => {
    expect(getPersonalPlanFeatures("free").map((f) => f.text)).toEqual([
      "Unlimited Flow dictation",
      "No meeting transcription",
      "No Obvee",
    ]);
    expect(getPersonalPlanFeatures("pro").map((f) => f.text)).toEqual([
      "Unlimited Flow dictation",
      "Unlimited meetings",
      "Obvee voice assistant: 100 minutes a month",
      "Buy more Obvee minutes: $5 per 10 minutes",
    ]);
    expect(getPersonalPlanFeatures("enterprise").map((f) => f.text)).toEqual([
      "Everything in Pro",
      "Custom Obvee & usage limits",
      "Dedicated support & security review",
    ]);
  });
});
