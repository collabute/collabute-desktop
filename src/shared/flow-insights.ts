/** Flow dictation insights and the team leaderboard (GET /api/flow/insights, /leaderboard). Counts only. */

export const FLOW_CATEGORIES = [
  "personal_message",
  "work_message",
  "email",
  "ai_prompt",
  "document",
  "code",
  "other",
] as const;
export type FlowCategory = (typeof FLOW_CATEGORIES)[number];

export type FlowLeaderboardPeriod = "week" | "all";

export interface FlowInsights {
  totalWords: number;
  totalTakes: number;
  totalFixes: number;
  wpm: number | null;
  wpmPercentile: number | null;
  weekly: { weekStart: string; words: number; desktopWords: number; mobileWords: number }[];
  days: { date: string; words: number; apps: number }[];
  streak: { current: number; longest: number };
  topApps: { app: string; words: number }[];
  categories: { category: FlowCategory; words: number }[];
}

export interface FlowLeaderboardEntry {
  userId: string;
  name: string | null;
  image: string | null;
  words: number;
  rank: number | null;
  isMe: boolean;
}

export interface FlowLeaderboard {
  period: FlowLeaderboardPeriod;
  periodStart: string | null;
  members: FlowLeaderboardEntry[];
  me: FlowLeaderboardEntry | null;
  hidden: boolean;
  reason?: "no_org";
}

export type FlowResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: "offline" | "signed_out" | "forbidden" | "failed" };

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** `YYYY-MM-DD` of a moment in this machine's local time. */
export function localDateKey(at: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
}

export function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function count(value: unknown): number {
  const number = typeof value === "string" ? Number(value) : value;
  return typeof number === "number" && Number.isFinite(number) ? Math.max(0, Math.round(number)) : 0;
}

function nullableNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

export function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export function list(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.map(record) : [];
}

function isCategory(value: unknown): value is FlowCategory {
  return typeof value === "string" && (FLOW_CATEGORIES as readonly string[]).includes(value);
}

/** Reads GET /api/flow/insights; missing or malformed fields become zeros and empty lists. */
export function parseFlowInsights(value: unknown): FlowInsights | null {
  if (!value || typeof value !== "object") return null;
  const raw = record(value);
  const streak = record(raw.streak);
  const percentile = nullableNumber(raw.wpmPercentile);
  return {
    totalWords: count(raw.totalWords),
    totalTakes: count(raw.totalTakes),
    totalFixes: count(raw.totalFixes),
    wpm: nullableNumber(raw.wpm),
    wpmPercentile: percentile === null ? null : Math.min(100, Math.round(percentile)),
    weekly: list(raw.weekly)
      .filter((week) => typeof week.weekStart === "string" && DATE.test(week.weekStart))
      .map((week) => ({
        weekStart: week.weekStart as string,
        words: count(week.words),
        desktopWords: count(week.desktopWords),
        mobileWords: count(week.mobileWords),
      })),
    days: list(raw.days)
      .filter((day) => typeof day.date === "string" && DATE.test(day.date))
      .map((day) => ({ date: day.date as string, words: count(day.words), apps: count(day.apps) })),
    streak: { current: count(streak.current), longest: count(streak.longest) },
    topApps: list(raw.topApps).flatMap((item) => {
      const app = text(item.app);
      return app ? [{ app, words: count(item.words) }] : [];
    }),
    categories: list(raw.categories).flatMap((item) =>
      isCategory(item.category) ? [{ category: item.category, words: count(item.words) }] : []
    ),
  };
}

function parseEntry(value: unknown): FlowLeaderboardEntry | null {
  const raw = record(value);
  const userId = text(raw.userId);
  if (!userId) return null;
  const rank = count(raw.rank);
  return {
    userId,
    name: text(raw.name),
    image: text(raw.image),
    words: count(raw.words),
    rank: rank > 0 ? rank : null,
    isMe: raw.isMe === true,
  };
}

/** Reads GET /api/flow/leaderboard, dropping members without an id. */
export function parseFlowLeaderboard(value: unknown): FlowLeaderboard | null {
  if (!value || typeof value !== "object") return null;
  const raw = record(value);
  return {
    period: raw.period === "all" ? "all" : "week",
    periodStart: text(raw.periodStart),
    members: (Array.isArray(raw.members) ? raw.members : []).flatMap((item) => {
      const entry = parseEntry(item);
      return entry ? [entry] : [];
    }),
    me: parseEntry(raw.me),
    hidden: raw.hidden === true,
    ...(raw.reason === "no_org" ? { reason: "no_org" as const } : {}),
  };
}

export function parseFlowPreferences(value: unknown): { flowLeaderboardHidden: boolean } | null {
  if (!value || typeof value !== "object") return null;
  const hidden = record(value).flowLeaderboardHidden;
  return typeof hidden === "boolean" ? { flowLeaderboardHidden: hidden } : null;
}
