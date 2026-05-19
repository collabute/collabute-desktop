import { describe, expect, it } from "bun:test";
import type { TrustProfile } from "../../shared/types";
import {
  formatTrustHeading,
  formatTrustLevel,
  formatTrustPolicy,
  getTrustReasonLines,
} from "./trust-profile";

const baseTrust: TrustProfile = {
  score: 82,
  level: "high",
  policy: "auto_execute_reversible",
  reasons: ["Most recent suggestions were accepted without edits."],
  outcomes: {
    accepted: 8,
    edited: 1,
    dismissed: 0,
    total: 9,
    windowDays: 30,
  },
  requirements: {
    minOutcomesRequired: 6,
    minActiveDaysRequired: 2,
  },
};

describe("trust profile display helpers", () => {
  it("formats the readable Collabute confidence heading", () => {
    expect(formatTrustHeading(baseTrust)).toBe(
      "Collabute's confidence with you: High — here's why."
    );
  });

  it("formats levels and policies as settings copy", () => {
    expect(formatTrustLevel("learning")).toBe("Learning");
    expect(formatTrustPolicy("confirm_preview")).toBe(
      "Show a preview before acting"
    );
  });

  it("adds learning requirements without exposing private content", () => {
    const lines = getTrustReasonLines({
      ...baseTrust,
      score: 54,
      level: "learning",
      policy: "ask_first",
      outcomes: {
        ...baseTrust.outcomes,
        accepted: 1,
        edited: 1,
        dismissed: 1,
        total: 3,
      },
      reasons: ["Still learning from 3 suggestion outcomes across 1 active day."],
    });

    expect(lines).toEqual([
      "Still learning from 3 suggestion outcomes across 1 active day.",
      "3 more reviewed suggestions needed for a stable score.",
    ]);
  });
});
