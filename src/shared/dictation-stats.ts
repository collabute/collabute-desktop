import type { DictationHistoryEntry } from "./dictation-history";

/**
 * Per-day word counts are kept this long (a calendar year and a bit, so the
 * year in review sees every day); totals are kept forever.
 */
export const DICTATION_STATS_DAYS = 400;
/** Typing speed the time-saved estimate compares against. */
export const TYPING_WORDS_PER_MINUTE = 40;
/** Speaking speed, so time spent talking isn't counted as saved. */
export const SPEAKING_WORDS_PER_MINUTE = 150;

/**
 * Running totals, kept apart from the capped history so clearing or
 * overflowing the history never resets them.
 */
export interface DictationStats {
  totalWords: number;
  sessions: number;
  /** Local calendar day (`YYYY-MM-DD`) → words dictated that day. */
  days: Record<string, number>;
}

export interface DictationStatsSummary {
  today: number;
  lastSevenDays: number;
  allTime: number;
  sessions: number;
  /** Typing time minus speaking time for every word dictated. */
  minutesSaved: number;
}

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

export function emptyDictationStats(): DictationStats {
  return { totalWords: 0, sessions: 0, days: {} };
}

/** Local calendar day of `date`, as `YYYY-MM-DD`. */
export function dictationDayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

const wordSegmenter =
  typeof Intl !== "undefined" && "Segmenter" in Intl
    ? new Intl.Segmenter(undefined, { granularity: "word" })
    : null;

/** Words in a transcript; punctuation and emoji don't count. */
export function countDictationWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  if (!wordSegmenter) return trimmed.split(/\s+/u).length;
  let count = 0;
  for (const segment of wordSegmenter.segment(trimmed)) {
    if (segment.isWordLike) count += 1;
  }
  return count;
}

function wholeCount(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.floor(value)
    : 0;
}

/** Days older than the window are dropped; `now` sets where it ends. */
function pruneDays(
  days: Record<string, number>,
  now: Date
): Record<string, number> {
  const oldest = new Date(now);
  oldest.setHours(0, 0, 0, 0);
  oldest.setDate(oldest.getDate() - (DICTATION_STATS_DAYS - 1));
  const cutoff = dictationDayKey(oldest);
  const kept: Record<string, number> = {};
  for (const [key, words] of Object.entries(days)) {
    if (key >= cutoff && words > 0) kept[key] = words;
  }
  return kept;
}

export function parseDictationStats(
  value: unknown,
  now: Date = new Date()
): DictationStats | null {
  if (!value || typeof value !== "object") return null;
  const record = value as {
    totalWords?: unknown;
    sessions?: unknown;
    days?: unknown;
  };
  const days: Record<string, number> = {};
  if (record.days && typeof record.days === "object") {
    for (const [key, words] of Object.entries(record.days)) {
      const count = wholeCount(words);
      if (DAY_KEY.test(key) && count > 0) days[key] = count;
    }
  }
  return {
    totalWords: wholeCount(record.totalWords),
    sessions: wholeCount(record.sessions),
    days: pruneDays(days, now),
  };
}

/** Adds one finished dictation. */
export function recordDictationStats(
  stats: DictationStats,
  text: string,
  now: Date
): DictationStats {
  const words = countDictationWords(text);
  if (words === 0) return stats;
  const key = dictationDayKey(now);
  return {
    totalWords: stats.totalWords + words,
    sessions: stats.sessions + 1,
    days: pruneDays({ ...stats.days, [key]: (stats.days[key] ?? 0) + words }, now),
  };
}

/**
 * First launch with stats: start from the history already on disk, so people
 * who dictated before the counters existed don't start at zero.
 */
export function seedDictationStats(
  history: readonly DictationHistoryEntry[],
  now: Date = new Date()
): DictationStats {
  let stats = emptyDictationStats();
  for (const entry of history) {
    const at = new Date(entry.createdAt);
    stats = recordDictationStats(
      stats,
      entry.text,
      Number.isNaN(at.getTime()) ? now : at
    );
  }
  return { ...stats, days: pruneDays(stats.days, now) };
}

/** Typing time minus speaking time for `words` dictated, in minutes. */
export function minutesSavedFor(words: number): number {
  return Math.max(
    0,
    words / TYPING_WORDS_PER_MINUTE - words / SPEAKING_WORDS_PER_MINUTE
  );
}

export function summarizeDictationStats(
  stats: DictationStats,
  now: Date = new Date()
): DictationStatsSummary {
  const today = dictationDayKey(now);
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - 6);
  const weekStart = dictationDayKey(start);
  let lastSevenDays = 0;
  for (const [key, words] of Object.entries(stats.days)) {
    if (key >= weekStart && key <= today) lastSevenDays += words;
  }
  const minutesSaved = minutesSavedFor(stats.totalWords);
  return {
    today: stats.days[today] ?? 0,
    lastSevenDays,
    allTime: stats.totalWords,
    sessions: stats.sessions,
    minutesSaved,
  };
}
