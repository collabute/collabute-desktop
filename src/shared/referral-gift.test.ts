import { describe, expect, it } from "bun:test";
import { parseReferralGiftState } from "./referral-gift";

describe("parseReferralGiftState", () => {
  it("reads gifts and progress", () => {
    const state = parseReferralGiftState({
      gifts: [{ id: "r1", role: "referrer", friendName: "Sam", grantedAt: "2026-11-10T10:00:00Z" }],
      progress: { wordsTotal: 640, goal: 2000, friendName: "Ana" },
    });
    expect(state).toEqual({
      gifts: [{ id: "r1", role: "referrer", friendName: "Sam", grantedAt: "2026-11-10T10:00:00Z" }],
      progress: { wordsTotal: 640, goal: 2000, friendName: "Ana" },
    });
  });

  it("drops malformed gifts and caps progress at the goal", () => {
    const state = parseReferralGiftState({
      gifts: [{ id: "r1", role: "admin", grantedAt: "x" }, { role: "referred" }, null],
      progress: { wordsTotal: 9000, goal: 2000 },
    });
    expect(state?.gifts).toEqual([]);
    expect(state?.progress).toEqual({ wordsTotal: 2000, goal: 2000, friendName: null });
  });

  it("returns null for a non-object", () => {
    expect(parseReferralGiftState("nope")).toBeNull();
  });
});
