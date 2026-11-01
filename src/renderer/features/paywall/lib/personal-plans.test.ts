import { describe, expect, it } from "bun:test";
import { normalizePersonalEntitlement } from "@shared/lib/billing";
import {
  formatTrialOffer,
  getCreditPackChoice,
  getPersonalPaywallHeadline,
  getPersonalPlanAction,
  getPersonalPlanFeatures,
} from "./personal-plans";

const free = normalizePersonalEntitlement({
  tier: "free",
  trial: { available: true, eligibleTiers: ["lite", "pro"] },
  usagePeriod: {
    start: "2026-11-01T00:00:00.000Z",
    end: "2026-12-01T00:00:00.000Z",
  },
});
const lite = normalizePersonalEntitlement({
  tier: "lite",
  meetings: { included: 10, used: 10 },
  usagePeriod: {
    start: "2026-11-01T00:00:00.000Z",
    end: "2026-12-01T00:00:00.000Z",
  },
});
const pro = normalizePersonalEntitlement({ tier: "pro" });
const ultra = normalizePersonalEntitlement({ tier: "ultra" });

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
  it("never mentions seats, teams, workspaces or admins", () => {
    for (const personal of [free, lite, pro, ultra]) {
      for (const reason of REASONS) {
        const headline = getPersonalPaywallHeadline(reason, personal);
        const text = [
          headline.eyebrow,
          headline.title,
          headline.turn,
          headline.description,
        ].join(" ");
        expect(text).not.toMatch(/seat|team|workspace|admin|14-day/i);
      }
    }
  });

  it("names Pro for Obvee", () => {
    expect(getPersonalPaywallHeadline("PLAN_REQUIRED_PRO", free).title).toBe(
      "Obvee is on the Pro plan."
    );
  });

  it("shows the meeting count and the next plan at the limit", () => {
    const headline = getPersonalPaywallHeadline("MEETING_LIMIT_REACHED", lite);
    expect(headline.eyebrow).toBe("10 of 10 meetings this month");
    expect(headline.description).toContain("Move to Pro");
  });

  it("offers credits on Pro and Ultra when Obvee minutes run out", () => {
    expect(
      getPersonalPaywallHeadline("OBVEE_MINUTES_EXHAUSTED", pro).description
    ).toContain("Buy more minutes");
    expect(
      getPersonalPaywallHeadline("OBVEE_MINUTES_EXHAUSTED", pro).description
    ).toContain("Ultra");
    expect(
      getPersonalPaywallHeadline("OBVEE_MINUTES_EXHAUSTED", ultra).description
    ).not.toContain("move to");
  });
});

describe("getPersonalPlanAction", () => {
  it("offers the $2 trial on Lite and Pro from Free", () => {
    expect(getPersonalPlanAction(free, "free")).toEqual({ kind: "current" });
    expect(getPersonalPlanAction(free, "lite")).toEqual({ kind: "trial" });
    expect(getPersonalPlanAction(free, "pro")).toEqual({ kind: "trial" });
    expect(getPersonalPlanAction(free, "ultra")).toEqual({
      kind: "subscribe",
    });
  });

  it("changes paid plans in the portal", () => {
    expect(getPersonalPlanAction(lite, "pro")).toEqual({
      kind: "change",
      direction: "upgrade",
    });
    expect(getPersonalPlanAction(ultra, "pro")).toEqual({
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
    expect(getPersonalPlanAction(used, "lite")).toEqual({ kind: "subscribe" });
  });
});

describe("plan copy", () => {
  it("formats the trial and credit packs", () => {
    expect(formatTrialOffer(free.trial)).toBe("$2 for 7 days");
    expect(getCreditPackChoice(1).label).toBe("10 min · $5");
    expect(getCreditPackChoice(3).label).toBe("30 min · $15");
    expect(getCreditPackChoice(6).label).toBe("60 min · $30");
  });

  it("lists what each plan has", () => {
    expect(getPersonalPlanFeatures("free").map((f) => f.text)).toEqual([
      "Unlimited Flow dictation",
      "No meeting transcription",
      "No Obvee",
    ]);
    expect(getPersonalPlanFeatures("ultra").map((f) => f.text)).toContain(
      "Unlimited meetings"
    );
  });
});
