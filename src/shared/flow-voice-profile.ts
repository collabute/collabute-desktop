/**
 * Flow "Your Voice" (POST /api/ai/voice-profile). The desktop sends counts and rates from its own
 * history, plus frequent phrases and learned corrections; never whole dictations. The result is
 * cached on this Mac and refreshed only when the word count crosses the next threshold.
 */
import type { FlowCategory, FlowResult } from "./flow-insights";

/** Unlocks at the first; refreshes once at each of the others. */
export const VOICE_PROFILE_THRESHOLDS = [2_000, 12_000, 37_000, 87_000] as const;
export const VOICE_PROFILE_UNLOCK_WORDS = VOICE_PROFILE_THRESHOLDS[0];
/** After a failed fetch, opening the page asks again at most this often; "Try again" always does. */
export const VOICE_PROFILE_RETRY_MS = 60 * 60 * 1000;
/** Profiles kept on this Mac, one per account, most recent first. */
export const VOICE_PROFILE_CACHE_ACCOUNTS = 5;

export type FlowError = Extract<FlowResult<unknown>, { ok: false }>["error"];

/** Mirrors the gateway's VoiceProfileRequestSchema. `samples` is never sent. */
export interface VoiceProfileRequest {
  totalWords: number;
  wordsPerMinute: number | null;
  topPhrases: { phrase: string; count: number }[];
  topCorrections: { from: string; to: string; count: number }[];
  fillerRate: number;
  avgSentenceWords: number;
  questionRate: number;
  exclamationRate: number;
  /** Words per local hour of day, 0-23. */
  hours: number[];
  /** Words per local weekday, 0 = Sunday. */
  weekdays: number[];
  categories: { category: FlowCategory; words: number }[];
  languages: { language: string; share: number }[];
}

/** Mirrors the gateway's VoiceProfileResult. */
export interface VoiceProfile {
  archetype: string;
  description: string;
  catchphrase: string | null;
  mostCorrectedWord: { from: string; to: string } | null;
  mostActive: { label: string; hour: number; weekday: number } | null;
  tips: string[];
  language?: string;
}

export type VoiceProfileState =
  | { status: "locked"; totalWords: number; unlockAt: number }
  | {
      status: "ready";
      totalWords: number;
      profile: VoiceProfile;
      /** The word count that brings the next refresh, or null after the last one. */
      nextRefreshAt: number | null;
      /** Set when a refresh was due but failed; the profile shown is the previous one. */
      refreshError?: FlowError;
    }
  | { status: "error"; totalWords: number; error: FlowError };

export interface VoiceProfileCache {
  userId: string;
  /** The threshold this profile was made at. */
  threshold: number;
  profile: VoiceProfile;
  fetchedAt: string;
}

/** The highest threshold reached, or null below the unlock. */
export function voiceProfileThreshold(totalWords: number): number | null {
  let reached: number | null = null;
  for (const threshold of VOICE_PROFILE_THRESHOLDS) if (totalWords >= threshold) reached = threshold;
  return reached;
}

export function nextVoiceProfileThreshold(totalWords: number): number | null {
  return VOICE_PROFILE_THRESHOLDS.find((threshold) => totalWords < threshold) ?? null;
}

/** A fetch is due when a threshold is reached that the cached profile (if any) predates. */
export function shouldFetchVoiceProfile(cache: VoiceProfileCache | null, totalWords: number): boolean {
  const threshold = voiceProfileThreshold(totalWords);
  return threshold !== null && (!cache || cache.threshold < threshold);
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function index(value: unknown, size: number): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < size ? value : null;
}

/** Reads the gateway's answer (or a cached copy). Null when the required parts are missing. */
export function parseVoiceProfile(value: unknown): VoiceProfile | null {
  const raw = record(value);
  if (!raw) return null;
  const archetype = text(raw.archetype);
  const description = text(raw.description);
  const tips = (Array.isArray(raw.tips) ? raw.tips : []).flatMap((tip) => {
    const value = text(tip);
    return value ? [value] : [];
  });
  if (!archetype || !description || tips.length === 0) return null;
  const correction = record(raw.mostCorrectedWord);
  const from = text(correction?.from);
  const to = text(correction?.to);
  const active = record(raw.mostActive);
  const hour = index(active?.hour, 24);
  const weekday = index(active?.weekday, 7);
  const language = text(raw.language);
  return {
    archetype,
    description,
    catchphrase: text(raw.catchphrase),
    mostCorrectedWord: from && to ? { from, to } : null,
    mostActive: hour !== null && weekday !== null ? { label: text(active?.label) ?? "", hour, weekday } : null,
    tips,
    ...(language ? { language } : {}),
  };
}

export function parseVoiceProfileCache(value: unknown): VoiceProfileCache | null {
  const raw = record(value);
  if (!raw) return null;
  const userId = text(raw.userId);
  const threshold = raw.threshold;
  const profile = parseVoiceProfile(raw.profile);
  if (!userId || !profile || !VOICE_PROFILE_THRESHOLDS.some((value) => value === threshold)) return null;
  return { userId, threshold: threshold as number, profile, fetchedAt: text(raw.fetchedAt) ?? "" };
}

/** The stored per-account profiles; unreadable entries are dropped. */
export function parseVoiceProfileCaches(value: unknown): VoiceProfileCache[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.flatMap((item) => {
    const cache = parseVoiceProfileCache(item);
    if (!cache || seen.has(cache.userId)) return [];
    seen.add(cache.userId);
    return [cache];
  });
}

/** `cache` replaces that account's entry and goes first; the oldest accounts fall off. */
export function storeVoiceProfileCache(
  caches: readonly VoiceProfileCache[],
  cache: VoiceProfileCache
): VoiceProfileCache[] {
  return [cache, ...caches.filter((entry) => entry.userId !== cache.userId)].slice(0, VOICE_PROFILE_CACHE_ACCOUNTS);
}

/**
 * The card's state: locked below the unlock, the cached profile while it's current, else one
 * fetch whose result is cached for this user at the threshold reached. A failed refresh keeps
 * showing the previous profile. Within VOICE_PROFILE_RETRY_MS of a failed fetch only a `manual`
 * retry asks the gateway again.
 */
export async function resolveVoiceProfile(input: {
  totalWords: number;
  userId: string | null;
  cache: VoiceProfileCache | null;
  fetch: () => Promise<FlowResult<VoiceProfile>>;
  save: (cache: VoiceProfileCache) => void;
  /** The last failed fetch for this user ("failed" only: offline and signed-out cost nothing). */
  lastFailure?: { at: number; error: FlowError } | null;
  manual?: boolean;
  now?: () => Date;
}): Promise<VoiceProfileState> {
  const { totalWords, userId } = input;
  const threshold = voiceProfileThreshold(totalWords);
  if (threshold === null) return { status: "locked", totalWords, unlockAt: VOICE_PROFILE_UNLOCK_WORDS };
  if (!userId) return { status: "error", totalWords, error: "signed_out" };
  const cache = input.cache?.userId === userId ? input.cache : null;
  const nextRefreshAt = nextVoiceProfileThreshold(totalWords);
  if (cache && !shouldFetchVoiceProfile(cache, totalWords)) {
    return { status: "ready", totalWords, profile: cache.profile, nextRefreshAt };
  }
  const now = input.now?.() ?? new Date();
  const recentFailure =
    !input.manual && input.lastFailure && now.getTime() - input.lastFailure.at < VOICE_PROFILE_RETRY_MS
      ? input.lastFailure
      : null;
  const result: FlowResult<VoiceProfile> = recentFailure
    ? { ok: false, error: recentFailure.error }
    : await input.fetch();
  if (!result.ok) {
    return cache
      ? { status: "ready", totalWords, profile: cache.profile, nextRefreshAt, refreshError: result.error }
      : { status: "error", totalWords, error: result.error };
  }
  input.save({
    userId,
    threshold,
    profile: result.data,
    fetchedAt: now.toISOString(),
  });
  return { status: "ready", totalWords, profile: result.data, nextRefreshAt };
}
