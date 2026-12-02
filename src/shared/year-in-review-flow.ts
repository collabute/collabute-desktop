/**
 * The Flow half of the year in review, from this Mac's per-day word counts (`DictationStats.days`), with
 * the gateway's per-day counts filling days the Mac no longer has. Pure; local counts never leave the Mac.
 */

import { minutesSavedFor, type DictationStats } from "./dictation-stats";
import type { LocalFlowYear } from "./year-in-review";

const DAY_MS = 86_400_000;
const DAY_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** `YYYY-MM-DD` → days since the epoch, so date math ignores time zones and DST. */
export function dayNumber(key: string): number | null {
  const match = DAY_KEY.exec(key);
  if (!match) return null;
  const time = Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3])
  );
  return Number.isNaN(time) ? null : Math.round(time / DAY_MS);
}

export function dayKeyOf(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

function wordsIn(
  days: Record<string, number>,
  from: string,
  to: string
): number {
  let total = 0;
  for (const [key, words] of Object.entries(days)) {
    if (key >= from && key <= to && words > 0) total += words;
  }
  return total;
}

/** The longest run of consecutive days with words; the earliest wins a tie. */
export function longestStreak(
  days: Record<string, number>
): { length: number; start: string; end: string } | null {
  const numbers = Object.entries(days)
    .filter(([, words]) => words > 0)
    .map(([key]) => dayNumber(key))
    .filter((day): day is number => day !== null)
    .sort((a, b) => a - b);
  let best: { length: number; start: number; end: number } | null = null;
  let runStart = 0;
  for (let i = 0; i < numbers.length; i += 1) {
    if (i === 0 || numbers[i]! !== numbers[i - 1]! + 1) runStart = numbers[i]!;
    const length = numbers[i]! - runStart + 1;
    if (!best || length > best.length)
      best = { length, start: runStart, end: numbers[i]! };
  }
  return best
    ? {
        length: best.length,
        start: dayKeyOf(best.start),
        end: dayKeyOf(best.end),
      }
    : null;
}

/** The day with the most words; the earliest wins a tie. */
export function bestDay(
  days: Record<string, number>
): { date: string; words: number } | null {
  let best: { date: string; words: number } | null = null;
  for (const key of Object.keys(days).sort()) {
    const words = days[key]!;
    if (words > 0 && (!best || words > best.words)) best = { date: key, words };
  }
  return best;
}

/** Words per 7-day block, from `start` through `end` (the last block may be short). */
export function weeklyTotals(
  days: Record<string, number>,
  start: string,
  end: string
): number[] {
  const from = dayNumber(start);
  const to = dayNumber(end);
  if (from === null || to === null || to < from) return [];
  const weeks: number[] = [];
  for (let week = from; week <= to; week += 7) {
    let total = 0;
    for (let day = week; day < week + 7 && day <= to; day += 1)
      total += days[dayKeyOf(day)] ?? 0;
    weeks.push(total);
  }
  return weeks;
}

export interface LocalFlowYearInput {
  /** This Mac's counters, or null when it has none. */
  stats: DictationStats | null;
  /** The gateway's per-day words (`/api/flow/insights` days), all devices. */
  serverDays?: readonly { date: string; words: number }[];
  /** The gateway's lifetime total (Flow progress), used when the Mac has no counts. */
  serverTotal?: number;
  /** Local calendar day today, `YYYY-MM-DD`. */
  today: string;
  year: number;
}

/**
 * The year's Flow numbers. Day counts are the larger of this Mac's and the gateway's for each day. The
 * total is the larger of: this Mac's lifetime counter minus anything counted after the year (the counter
 * only started in 2026), the year's day counts, and the gateway's total.
 */
export function computeLocalFlowYear(
  input: LocalFlowYearInput
): LocalFlowYear | null {
  const yearStart = `${input.year}-01-01`;
  const yearEnd = `${input.year}-12-31`;
  const last = input.today < yearEnd ? input.today : yearEnd;
  if (last < yearStart) return null;

  const days: Record<string, number> = {};
  const add = (key: string, words: number) => {
    if (
      key < yearStart ||
      key > last ||
      !(words > 0) ||
      dayNumber(key) === null
    )
      return;
    days[key] = Math.max(days[key] ?? 0, Math.floor(words));
  };
  for (const [key, words] of Object.entries(input.stats?.days ?? {}))
    add(key, words);
  for (const day of input.serverDays ?? []) add(day.date, day.words);

  const dayTotal = wordsIn(days, yearStart, yearEnd);
  const localAfter = wordsIn(
    input.stats?.days ?? {},
    `${input.year + 1}-01-01`,
    "9999-12-31"
  );
  const localTotal = Math.max(0, (input.stats?.totalWords ?? 0) - localAfter);
  const serverAfter = (input.serverDays ?? [])
    .filter((day) => day.date > yearEnd)
    .reduce((sum, day) => sum + Math.max(0, day.words), 0);
  const serverTotal = Math.max(0, (input.serverTotal ?? 0) - serverAfter);
  const words = Math.max(dayTotal, localTotal, serverTotal);
  if (words <= 0) return null;

  const keys = Object.keys(days).sort();
  const start = keys[0] ?? null;
  return {
    words,
    minutesSaved: minutesSavedFor(words),
    streak: longestStreak(days),
    bestDay: bestDay(days),
    weekly: start ? weeklyTotals(days, start, last) : [],
    days,
    coverage: start ? { start, end: last } : null,
  };
}
