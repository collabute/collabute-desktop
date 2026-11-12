import { describe, expect, it } from "bun:test";
import type { FlowResult } from "./flow-insights";
import {
  nextVoiceProfileThreshold,
  parseVoiceProfile,
  parseVoiceProfileCache,
  parseVoiceProfileCaches,
  resolveVoiceProfile,
  shouldFetchVoiceProfile,
  storeVoiceProfileCache,
  VOICE_PROFILE_RETRY_MS,
  voiceProfileThreshold,
  type VoiceProfile,
  type VoiceProfileCache,
} from "./flow-voice-profile";

const profile: VoiceProfile = {
  archetype: "The Clear Commander",
  description: "You get to the point.",
  catchphrase: "sounds good",
  mostCorrectedWord: { from: "behrouz", to: "Behrooz" },
  mostActive: { label: "Tuesday mornings", hour: 9, weekday: 2 },
  tips: ["Pause between thoughts."],
};

const cacheAt = (threshold: number, userId = "u1"): VoiceProfileCache => ({
  userId,
  threshold,
  profile,
  fetchedAt: "2026-11-01T00:00:00.000Z",
});

const NOW = new Date("2026-11-12T10:00:00.000Z");

function run(
  totalWords: number,
  cache: VoiceProfileCache | null,
  result: FlowResult<VoiceProfile> = { ok: true, data: profile },
  userId: string | null = "u1",
  extra: { lastFailure?: { at: number; error: "failed" }; manual?: boolean } = {}
) {
  const calls = { fetch: 0, saved: [] as VoiceProfileCache[] };
  const state = resolveVoiceProfile({
    totalWords,
    userId,
    cache,
    ...extra,
    fetch: async () => {
      calls.fetch += 1;
      return result;
    },
    save: (value) => calls.saved.push(value),
    now: () => NOW,
  });
  return { state, calls };
}

describe("voice profile thresholds", () => {
  it("unlocks at 2,000 and refreshes at 12k, 37k and 87k", () => {
    expect(voiceProfileThreshold(0)).toBeNull();
    expect(voiceProfileThreshold(1_999)).toBeNull();
    expect(voiceProfileThreshold(2_000)).toBe(2_000);
    expect(voiceProfileThreshold(11_999)).toBe(2_000);
    expect(voiceProfileThreshold(12_000)).toBe(12_000);
    expect(voiceProfileThreshold(40_000)).toBe(37_000);
    expect(voiceProfileThreshold(1_000_000)).toBe(87_000);
  });

  it("names the next threshold, none after the last", () => {
    expect(nextVoiceProfileThreshold(500)).toBe(2_000);
    expect(nextVoiceProfileThreshold(2_000)).toBe(12_000);
    expect(nextVoiceProfileThreshold(86_999)).toBe(87_000);
    expect(nextVoiceProfileThreshold(87_000)).toBeNull();
  });

  it("fetches only when a newer threshold is reached", () => {
    expect(shouldFetchVoiceProfile(null, 1_999)).toBe(false);
    expect(shouldFetchVoiceProfile(null, 2_000)).toBe(true);
    expect(shouldFetchVoiceProfile(cacheAt(2_000), 11_999)).toBe(false);
    expect(shouldFetchVoiceProfile(cacheAt(2_000), 12_000)).toBe(true);
    expect(shouldFetchVoiceProfile(cacheAt(87_000), 500_000)).toBe(false);
    // Counts that went down (stats reset) keep the newer profile.
    expect(shouldFetchVoiceProfile(cacheAt(37_000), 13_000)).toBe(false);
  });
});

describe("resolveVoiceProfile", () => {
  it("stays locked below the unlock without calling the gateway", async () => {
    const { state, calls } = run(1_250, null);
    expect(await state).toEqual({ status: "locked", totalWords: 1_250, unlockAt: 2_000 });
    expect(calls.fetch).toBe(0);
  });

  it("fetches once at the unlock and caches it for the user and threshold", async () => {
    const { state, calls } = run(2_400, null);
    expect(await state).toEqual({ status: "ready", totalWords: 2_400, profile, nextRefreshAt: 12_000 });
    expect(calls.fetch).toBe(1);
    expect(calls.saved).toEqual([
      { userId: "u1", threshold: 2_000, profile, fetchedAt: "2026-11-12T10:00:00.000Z" },
    ]);
  });

  it("serves the cache until the next threshold", async () => {
    const { state, calls } = run(11_000, cacheAt(2_000));
    expect(await state).toEqual({ status: "ready", totalWords: 11_000, profile, nextRefreshAt: 12_000 });
    expect(calls.fetch).toBe(0);
    expect(calls.saved).toEqual([]);
  });

  it("refreshes when the next threshold is crossed", async () => {
    const fresh = { ...profile, archetype: "The Warm Explainer" };
    const { state, calls } = run(12_500, cacheAt(2_000), { ok: true, data: fresh });
    expect(await state).toEqual({ status: "ready", totalWords: 12_500, profile: fresh, nextRefreshAt: 37_000 });
    expect(calls.saved.map((saved) => saved.threshold)).toEqual([12_000]);
  });

  it("ignores another account's cache", async () => {
    const { state, calls } = run(5_000, cacheAt(2_000, "someone-else"));
    await state;
    expect(calls.fetch).toBe(1);
    expect(calls.saved[0]?.userId).toBe("u1");
  });

  it("keeps the previous profile when a refresh fails, and tries again next time", async () => {
    const { state, calls } = run(40_000, cacheAt(12_000), { ok: false, error: "failed" });
    expect(await state).toEqual({
      status: "ready",
      totalWords: 40_000,
      profile,
      nextRefreshAt: 87_000,
      refreshError: "failed",
    });
    expect(calls.saved).toEqual([]);
    const again = run(40_000, cacheAt(12_000));
    await again.state;
    expect(again.calls.fetch).toBe(1);
  });

  it("doesn't ask again on page open within an hour of a failure, but Try again does", async () => {
    const lastFailure = { at: NOW.getTime() - 10 * 60 * 1000, error: "failed" as const };
    const quiet = run(3_000, null, undefined, "u1", { lastFailure });
    expect(await quiet.state).toEqual({ status: "error", totalWords: 3_000, error: "failed" });
    expect(quiet.calls.fetch).toBe(0);

    const stale = run(13_000, cacheAt(2_000), undefined, "u1", { lastFailure });
    expect(await stale.state).toMatchObject({ status: "ready", profile, refreshError: "failed" });
    expect(stale.calls.fetch).toBe(0);

    const manual = run(3_000, null, undefined, "u1", { lastFailure, manual: true });
    expect(await manual.state).toMatchObject({ status: "ready" });
    expect(manual.calls.fetch).toBe(1);

    const later = run(3_000, null, undefined, "u1", {
      lastFailure: { at: NOW.getTime() - VOICE_PROFILE_RETRY_MS, error: "failed" },
    });
    await later.state;
    expect(later.calls.fetch).toBe(1);
  });

  it("reports a failed first fetch without caching", async () => {
    const { state, calls } = run(3_000, null, { ok: false, error: "offline" });
    expect(await state).toEqual({ status: "error", totalWords: 3_000, error: "offline" });
    expect(calls.saved).toEqual([]);
  });

  it("needs a signed-in user once unlocked", async () => {
    const { state, calls } = run(3_000, null, undefined, null);
    expect(await state).toEqual({ status: "error", totalWords: 3_000, error: "signed_out" });
    expect(calls.fetch).toBe(0);
  });
});

describe("parseVoiceProfile", () => {
  it("reads the gateway result", () => {
    expect(parseVoiceProfile({ ...profile, language: "en" })).toEqual({ ...profile, language: "en" });
  });

  it("drops bad optional parts and rejects a profile without the essentials", () => {
    expect(
      parseVoiceProfile({ ...profile, catchphrase: "", mostCorrectedWord: { from: "a" }, mostActive: { hour: 24, weekday: 1 } })
    ).toEqual({ ...profile, catchphrase: null, mostCorrectedWord: null, mostActive: null });
    expect(parseVoiceProfile({ ...profile, tips: [] })).toBeNull();
    expect(parseVoiceProfile({ ...profile, archetype: " " })).toBeNull();
    expect(parseVoiceProfile(null)).toBeNull();
  });
});

describe("parseVoiceProfileCache", () => {
  it("round-trips a cache entry and rejects unknown thresholds", () => {
    const cache = cacheAt(12_000);
    expect(parseVoiceProfileCache(JSON.parse(JSON.stringify(cache)))).toEqual(cache);
    expect(parseVoiceProfileCache({ ...cache, threshold: 5_000 })).toBeNull();
    expect(parseVoiceProfileCache({ ...cache, userId: "" })).toBeNull();
    expect(parseVoiceProfileCache("nope")).toBeNull();
  });
});

describe("per-account cache", () => {
  it("keeps one profile per account, newest first, at most five", () => {
    let caches: VoiceProfileCache[] = [];
    for (const id of ["a", "b", "c", "d", "e", "f"]) caches = storeVoiceProfileCache(caches, cacheAt(2_000, id));
    expect(caches.map((entry) => entry.userId)).toEqual(["f", "e", "d", "c", "b"]);
    caches = storeVoiceProfileCache(caches, cacheAt(12_000, "c"));
    expect(caches.map((entry) => `${entry.userId}:${entry.threshold}`)).toEqual([
      "c:12000",
      "f:2000",
      "e:2000",
      "d:2000",
      "b:2000",
    ]);
  });

  it("reads the stored list, dropping bad and duplicate entries", () => {
    const stored = JSON.parse(JSON.stringify([cacheAt(2_000, "a"), { nope: true }, cacheAt(12_000, "a"), cacheAt(2_000, "b")]));
    expect(parseVoiceProfileCaches(stored).map((entry) => entry.userId)).toEqual(["a", "b"]);
    expect(parseVoiceProfileCaches(null)).toEqual([]);
  });
});
