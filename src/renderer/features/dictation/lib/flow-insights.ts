import type { FlowInsights, FlowLeaderboard, FlowLeaderboardEntry } from "@shared/flow-insights";

const DAY_MS = 86_400_000;
export const HEATMAP_WEEKS = 26;

/** Calendar math on `YYYY-MM-DD` strings in UTC, so DST never shifts a day. */
function toUtc(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

export function addDays(date: string, days: number): string {
  return new Date(toUtc(date) + days * DAY_MS).toISOString().slice(0, 10);
}

/** 0 for none, then 1-249, 250-499, 500-749 and 750+ words. */
export function heatmapBand(words: number): 0 | 1 | 2 | 3 | 4 {
  if (words <= 0) return 0;
  if (words < 250) return 1;
  if (words < 500) return 2;
  if (words < 750) return 3;
  return 4;
}

export interface HeatmapCell {
  date: string;
  words: number;
  apps: number;
  band: 0 | 1 | 2 | 3 | 4;
  future: boolean;
}

/** One column per week, Sunday to Saturday, oldest first; the last column holds `today`. */
export function buildHeatmap(
  days: FlowInsights["days"],
  today: string,
  weeks = HEATMAP_WEEKS
): HeatmapCell[][] {
  const byDate = new Map(days.map((day) => [day.date, day]));
  const weekday = new Date(toUtc(today)).getUTCDay();
  const first = addDays(today, -weekday - 7 * (weeks - 1));
  return Array.from({ length: weeks }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => {
      const date = addDays(first, week * 7 + day);
      const future = date > today;
      const entry = future ? undefined : byDate.get(date);
      const words = entry?.words ?? 0;
      return { date, words, apps: entry?.apps ?? 0, band: heatmapBand(words), future };
    })
  );
}

/** The streak, and whether today still needs a take to keep it going. */
export function streakStatus(insights: Pick<FlowInsights, "days" | "streak">, today: string) {
  const dictatedToday = insights.days.some((day) => day.date === today && day.words > 0);
  return {
    current: insights.streak.current,
    longest: Math.max(insights.streak.longest, insights.streak.current),
    atRisk: insights.streak.current > 0 && !dictatedToday,
  };
}

/** The top `limit` entries with each one's share of all listed words (0-1). */
export function withShares<T extends { words: number }>(items: readonly T[], limit = 5) {
  const total = items.reduce((sum, item) => sum + item.words, 0);
  return items.slice(0, limit).map((item) => ({ ...item, share: total > 0 ? item.words / total : 0 }));
}

export interface LeaderboardView {
  podium: FlowLeaderboardEntry[];
  rest: FlowLeaderboardEntry[];
  /** The caller, shown under the list when they're not in it (outside the top 50). */
  pinned: FlowLeaderboardEntry | null;
  empty: "no_org" | "hidden" | "no_words" | null;
}

export function leaderboardView(board: FlowLeaderboard): LeaderboardView {
  if (board.reason === "no_org") return { podium: [], rest: [], pinned: null, empty: "no_org" };
  const members = board.members;
  const pinned =
    !board.hidden && board.me && !members.some((entry) => entry.isMe) ? board.me : null;
  const empty = members.length > 0 ? null : board.hidden ? "hidden" : "no_words";
  return { podium: members.slice(0, 3), rest: members.slice(3), pinned, empty };
}

/** Podium slots left to right in reading order: second, first, third. */
export function podiumOrder<T>(podium: readonly T[]): { entry: T; place: number }[] {
  return [1, 0, 2].flatMap((index) => (podium[index] ? [{ entry: podium[index], place: index + 1 }] : []));
}

/** Words this ISO week (the last weekly bucket when it covers today). */
export function wordsThisWeek(weekly: FlowInsights["weekly"], today: string): number {
  const last = weekly.at(-1);
  return last && last.weekStart <= today && today < addDays(last.weekStart, 7) ? last.words : 0;
}

export function initials(name: string | null): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((part) => Array.from(part)[0]?.toUpperCase() ?? "").join("") || "?";
}
