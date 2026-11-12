import { describe, expect, it } from "bun:test";
import type { DictationHistoryEntry } from "../../../shared/dictation-history";
import {
  buildVoiceProfileRequest,
  detectLanguage,
  recentSample,
  VOICE_PROFILE_SAMPLE_WORDS,
} from "./voice-profile-request";

let next = 0;
function take(text: string, createdAt = "2026-11-10T09:30:00"): DictationHistoryEntry {
  next += 1;
  return { id: `t${next}`, text, createdAt };
}

const base = { dictionary: [], totalWords: 2_500, wordsPerMinute: 142.6, categories: [] };

describe("buildVoiceProfileRequest", () => {
  it("sends counts and rates in the gateway's shape", () => {
    const request = buildVoiceProfileRequest({
      ...base,
      history: [take("Can you send it today? Thanks!"), take("Um the report is done.")],
      categories: [{ category: "email", words: 40 }],
    });
    expect(request.totalWords).toBe(2_500);
    expect(request.wordsPerMinute).toBe(143);
    expect(request.hours).toHaveLength(24);
    expect(request.weekdays).toHaveLength(7);
    // 2026-11-10 is a Tuesday; both takes were at 9 local time.
    expect(request.hours[9]).toBe(11);
    expect(request.weekdays[2]).toBe(11);
    expect(request.questionRate).toBeCloseTo(1 / 3, 3);
    expect(request.exclamationRate).toBeCloseTo(1 / 3, 3);
    expect(request.avgSentenceWords).toBeCloseTo(11 / 3, 3);
    expect(request.fillerRate).toBeCloseTo(1 / 11, 3);
    expect(request.categories).toEqual([{ category: "email", words: 40 }]);
    expect(request.languages).toEqual([{ language: "en", share: 1 }]);
    expect(request).not.toHaveProperty("samples");
  });

  it("only sends phrases said in three separate takes, never one-off text", () => {
    const request = buildVoiceProfileRequest({
      ...base,
      history: [
        take("Sounds good, my number is 555 0100."),
        take("Sounds good to me."),
        take("ok sounds good"),
        take("My password is hunter two hunter two hunter two."),
      ],
    });
    expect(request.topPhrases).toEqual([{ phrase: "sounds good", count: 3 }]);
  });

  it("never sends any part of an email address or link", () => {
    const history = [1, 2, 3].map(() =>
      take("Email me at behrooz.evans@gmail.com or check https://collabute.ai/pricing or www.example.org later today")
    );
    const phrases = buildVoiceProfileRequest({ ...base, history }).topPhrases.map((entry) => entry.phrase);
    expect(phrases).toContain("email me at");
    expect(phrases).toContain("later today");
    for (const leaked of ["behrooz", "gmail", "https", "collabute", "pricing", "example", "www"]) {
      expect(phrases.some((phrase) => phrase.split(" ").includes(leaked))).toBe(false);
    }
    // The dropped token ends the clause: words either side never join up.
    expect(phrases.some((phrase) => phrase.includes("at or") || phrase.includes("check or"))).toBe(false);
  });

  it("drops a short phrase that only ever came inside a longer one", () => {
    const request = buildVoiceProfileRequest({
      ...base,
      history: [take("Let me know."), take("let me know thanks"), take("Please let me know!")],
    });
    expect(request.topPhrases).toEqual([{ phrase: "let me know", count: 3 }]);
  });

  it("skips phrases made only of stopwords and never crosses numbers or punctuation", () => {
    const request = buildVoiceProfileRequest({
      ...base,
      history: [take("in the end, 42 apples"), take("in the end. 42 apples"), take("In the end 42 apples")],
    });
    expect(request.topPhrases.map((entry) => entry.phrase)).toEqual(["in the end"]);
  });

  it("sends learned fixes with how often the fixed word shows up", () => {
    const request = buildVoiceProfileRequest({
      ...base,
      history: [take("Thanks Behrooz."), take("behrooz and Behroozi")],
      dictionary: [
        { id: "1", from: "behrouz", to: "Behrooz", learned: true },
        { id: "2", from: "collab ute", to: "Collabute" },
        { id: "3", from: "x".repeat(41), to: "long", learned: true },
      ],
    });
    expect(request.topCorrections).toEqual([{ from: "behrouz", to: "Behrooz", count: 2 }]);
  });

  it("reads only the most recent ~20k words", () => {
    const history = Array.from({ length: 50 }, (_, i) => take(`word${"x".repeat(i % 3)} `.repeat(1_000)));
    const sample = recentSample(history);
    expect(sample).toEqual(history.slice(0, VOICE_PROFILE_SAMPLE_WORDS / 1_000));
  });

  it("builds from a huge history quickly", () => {
    const vocabulary = Array.from({ length: 3_000 }, (_, i) => `w${i.toString(36)}a`.replace(/[0-9]/g, (d) => "bcdefghijk"[Number(d)]));
    let seed = 7;
    const random = () => {
      seed = (seed * 48_271) % 2_147_483_647;
      return seed;
    };
    const history = Array.from({ length: 500 }, () =>
      take(Array.from({ length: 2_500 }, () => vocabulary[random() % vocabulary.length]).join(" ") + ".")
    );
    // Best of three, so a busy test machine doesn't fail it; unbounded, this took seconds or ran out of memory.
    let fastest = Infinity;
    let request = buildVoiceProfileRequest({ ...base, history: [] });
    for (let run = 0; run < 3; run += 1) {
      const started = performance.now();
      request = buildVoiceProfileRequest({ ...base, history });
      fastest = Math.min(fastest, performance.now() - started);
    }
    expect(request.hours.reduce((sum, value) => sum + value, 0)).toBeLessThanOrEqual(VOICE_PROFILE_SAMPLE_WORDS + 2_500);
    // GitHub's Windows runners are slower: 132–168 ms there against ~20 ms on a Mac.
    // 400 ms still fails the unbounded version, which took seconds.
    expect(fastest).toBeLessThan(process.platform === "win32" ? 400 : 100);
  });

  it("handles an empty history", () => {
    const request = buildVoiceProfileRequest({ ...base, history: [], wordsPerMinute: null });
    expect(request.wordsPerMinute).toBeNull();
    expect(request.topPhrases).toEqual([]);
    expect(request.fillerRate).toBe(0);
    expect(request.avgSentenceWords).toBe(0);
    expect(request.languages).toEqual([]);
    expect(request.hours.every((value) => value === 0)).toBe(true);
  });
});

describe("detectLanguage", () => {
  it("tells Persian from Arabic and picks the main script", () => {
    expect(detectLanguage("سلام، چطوری؟ می‌خواهم بگویم")).toBe("fa");
    expect(detectLanguage("مرحبا كيف حالك")).toBe("ar");
    expect(detectLanguage("hello there")).toBe("en");
    expect(detectLanguage("привет")).toBe("ru");
    expect(detectLanguage("12345")).toBeNull();
  });
});
