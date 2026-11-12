import { describe, expect, it } from "bun:test";
import {
  currentStreak,
  milestoneProgress,
  nextMilestone,
  parseShownMilestones,
  referralMessage,
} from "./flow-milestones";

describe("currentStreak", () => {
  it("counts the run ending today", () => {
    expect(currentStreak(["2026-11-10", "2026-11-11", "2026-11-12"], "2026-11-12")).toBe(3);
  });

  it("counts the run ending yesterday while today has no dictation", () => {
    expect(currentStreak(["2026-11-10", "2026-11-11"], "2026-11-12")).toBe(2);
  });

  it("is 0 after a missed day", () => {
    expect(currentStreak(["2026-11-09", "2026-11-10"], "2026-11-12")).toBe(0);
  });

  it("stops at a gap and crosses month and year ends", () => {
    expect(currentStreak(["2025-12-28", "2025-12-30", "2025-12-31", "2026-01-01"], "2026-01-01")).toBe(3);
  });

  it("ignores duplicates and uses calendar days across DST changes", () => {
    const days = ["2026-11-01", "2026-11-01", "2026-10-31", "2026-11-02", "2026-03-08", "2026-03-07"];
    expect(currentStreak(days, "2026-11-02")).toBe(3);
    expect(currentStreak(days, "2026-03-08")).toBe(2);
  });
});

describe("milestoneProgress", () => {
  const insights = {
    totalWords: 2_000,
    days: [
      { date: "2026-11-10", words: 300 },
      { date: "2026-11-11", words: 40 },
      { date: "2026-11-09", words: 0 },
    ],
    streak: { current: 1 },
  };

  it("takes the lifetime words from the gateway only, as the referral unlock counts them", () => {
    expect(milestoneProgress(insights, "2026-11-12").totalWords).toBe(2_000);
  });

  it("counts the streak from the gateway's per-user days, skipping empty days", () => {
    expect(milestoneProgress(insights, "2026-11-12")).toEqual({ totalWords: 2_000, streak: 2, dictatedToday: false });
    expect(
      milestoneProgress({ ...insights, days: [...insights.days, { date: "2026-11-12", words: 5 }] }, "2026-11-12")
    ).toEqual({ totalWords: 2_000, streak: 3, dictatedToday: true });
  });

  it("keeps the gateway's streak when it reaches further back than the days it sent", () => {
    expect(milestoneProgress({ ...insights, streak: { current: 200 } }, "2026-11-12").streak).toBe(200);
  });
});

describe("referralMessage", () => {
  it("waits for a referral fetch made after the milestone", () => {
    expect(referralMessage({ gifts: [{ role: "referred" }] }, false)).toBe("wait");
  });

  it("says unlocked only when the gateway granted the user's own gift", () => {
    expect(referralMessage({ gifts: [{ role: "referred" }] }, true)).toBe("unlocked");
  });

  it("says how inviting works while the referral is still in progress, or for a referrer's gift", () => {
    expect(referralMessage({ gifts: [] }, true)).toBe("invite");
    expect(referralMessage({ gifts: [{ role: "referrer" }] }, true)).toBe("invite");
    expect(referralMessage(null, true)).toBe("invite");
  });
});

describe("nextMilestone", () => {
  it("records what was already reached without showing it the first time", () => {
    const decision = nextMilestone({ totalWords: 12_000, streak: 8 }, null);
    expect(decision.milestone).toBeNull();
    expect(decision.shown).toEqual(["words:1000", "words:2000", "words:5000", "words:10000", "streak:3", "streak:7"]);
  });

  it("starts empty for someone with no words yet", () => {
    expect(nextMilestone({ totalWords: 0, streak: 0 }, null)).toEqual({ milestone: null, shown: [] });
  });

  it("shows a newly reached milestone once", () => {
    const first = nextMilestone({ totalWords: 1_050, streak: 1 }, []);
    expect(first.milestone).toEqual({ kind: "words", value: 1_000, referralUnlocked: false });
    expect(first.shown).toEqual(["words:1000"]);
    expect(nextMilestone({ totalWords: 1_400, streak: 1 }, first.shown).milestone).toBeNull();
  });

  it("shows only the highest when several are reached at once, and skips the rest for good", () => {
    const decision = nextMilestone({ totalWords: 26_000, streak: 0 }, ["words:1000", "words:2000"]);
    expect(decision.milestone).toEqual({ kind: "words", value: 25_000, referralUnlocked: false });
    expect(decision.shown).toEqual(["words:1000", "words:2000", "words:5000", "words:10000", "words:25000"]);
    expect(nextMilestone({ totalWords: 26_000, streak: 0 }, decision.shown).milestone).toBeNull();
  });

  it("flags the referral unlock at 2,000 words, also when a higher one wins", () => {
    expect(nextMilestone({ totalWords: 2_000, streak: 0 }, ["words:1000"]).milestone).toEqual({
      kind: "words",
      value: 2_000,
      referralUnlocked: true,
    });
    expect(nextMilestone({ totalWords: 5_100, streak: 0 }, ["words:1000"]).milestone).toEqual({
      kind: "words",
      value: 5_000,
      referralUnlocked: true,
    });
    expect(nextMilestone({ totalWords: 5_100, streak: 0 }, ["words:1000", "words:2000"]).milestone?.referralUnlocked).toBe(
      false
    );
  });

  it("shows words first and keeps a streak milestone for the next time", () => {
    const words = nextMilestone({ totalWords: 1_200, streak: 7 }, ["streak:3"]);
    expect(words.milestone?.kind).toBe("words");
    expect(words.shown).not.toContain("streak:7");
    const streak = nextMilestone({ totalWords: 1_200, streak: 7 }, words.shown);
    expect(streak.milestone).toEqual({ kind: "streak", value: 7, referralUnlocked: false });
    expect(nextMilestone({ totalWords: 1_200, streak: 7 }, streak.shown).milestone).toBeNull();
  });

  it("doesn't re-show a streak milestone after the streak breaks and rebuilds", () => {
    const shown = nextMilestone({ totalWords: 0, streak: 3 }, []).shown;
    expect(nextMilestone({ totalWords: 0, streak: 3 }, shown).milestone).toBeNull();
  });
});

describe("parseShownMilestones", () => {
  it("reads a stored list and drops non-strings", () => {
    expect(parseShownMilestones('["words:1000", 3, "streak:3"]')).toEqual(["words:1000", "streak:3"]);
  });

  it("reads missing or broken storage as never stored", () => {
    expect(parseShownMilestones(null)).toBeNull();
    expect(parseShownMilestones("{")).toBeNull();
    expect(parseShownMilestones('{"a":1}')).toBeNull();
  });
});
