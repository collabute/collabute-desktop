/** Org-wide Flow usage for owners and admins (GET /api/flow/team-usage and its CSV). Counts only. */
import { count, list, record, text } from "./flow-insights";

export const TEAM_USAGE_RANGES = ["7d", "30d", "90d", "all"] as const;
export type TeamUsageRange = (typeof TEAM_USAGE_RANGES)[number];
export const TEAM_USAGE_CSV_COLUMNS = ["user", "email", "app", "words", "takes"] as const;
export type TeamUsageCsvColumn = (typeof TEAM_USAGE_CSV_COLUMNS)[number];

export interface TeamUsageMember {
  userId: string;
  name: string | null;
  email: string | null;
  image: string | null;
  role: string;
  words: number;
  takes: number;
  lastActive: string | null;
}

export interface TeamUsage {
  range: TeamUsageRange;
  from: string | null;
  to: string | null;
  totals: { words: number; takes: number; activeUsers: number; members: number };
  /** Percent vs the previous period (one decimal); null without prior data or for `all`. */
  change: { words: number | null; activeUsers: number | null };
  wordsByWeek: { weekStart: string; words: number; desktopWords: number; mobileWords: number }[];
  activeUsers: {
    daily: { date: string; users: number }[];
    weekly: { weekStart: string; users: number }[];
    monthly: { month: string; users: number }[];
  };
  /** `share` is 0-100 percent of all words in the range. */
  topApps: { app: string; words: number; share: number }[];
  distinctApps: number;
  members: TeamUsageMember[];
  reason?: "no_org";
}

export interface TeamUsageQuery {
  range: TeamUsageRange;
  app?: string | null;
}

export type TeamUsageExportResult =
  | { ok: true; filename: string; truncated: boolean }
  | { ok: false; error: "offline" | "signed_out" | "forbidden" | "canceled" | "failed" };

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-\d{2}$/;

export function isTeamUsageRange(value: unknown): value is TeamUsageRange {
  return typeof value === "string" && (TEAM_USAGE_RANGES as readonly string[]).includes(value);
}

function percent(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function dated<K extends string>(value: unknown, key: K, pattern: RegExp) {
  return list(value).filter((row): row is Record<K, string> & Record<string, unknown> => {
    const date = row[key];
    return typeof date === "string" && pattern.test(date);
  });
}

function parseMember(value: Record<string, unknown>): TeamUsageMember | null {
  const userId = text(value.userId);
  if (!userId) return null;
  return {
    userId,
    name: text(value.name),
    email: text(value.email),
    image: text(value.image),
    role: text(value.role) ?? "member",
    words: count(value.words),
    takes: count(value.takes),
    lastActive: text(value.lastActive),
  };
}

/** Reads GET /api/flow/team-usage; missing or malformed fields become zeros and empty lists. */
export function parseTeamUsage(value: unknown): TeamUsage | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = record(value);
  const totals = record(raw.totals);
  const change = record(raw.change);
  const active = record(raw.activeUsers);
  return {
    range: isTeamUsageRange(raw.range) ? raw.range : "30d",
    from: text(raw.from),
    to: text(raw.to),
    totals: {
      words: count(totals.words),
      takes: count(totals.takes),
      activeUsers: count(totals.activeUsers),
      members: count(totals.members),
    },
    change: { words: percent(change.words), activeUsers: percent(change.activeUsers) },
    wordsByWeek: dated(raw.wordsByWeek, "weekStart", DATE).map((week) => {
      const words = count(week.words);
      const mobileWords = Math.min(words, count(week.mobileWords));
      const rest = words - mobileWords;
      const desktopWords = week.desktopWords === undefined ? rest : Math.min(rest, count(week.desktopWords));
      return { weekStart: week.weekStart, words, desktopWords, mobileWords };
    }),
    activeUsers: {
      daily: dated(active.daily, "date", DATE).map((day) => ({ date: day.date, users: count(day.users) })),
      weekly: dated(active.weekly, "weekStart", DATE).map((week) => ({ weekStart: week.weekStart, users: count(week.users) })),
      monthly: dated(active.monthly, "month", MONTH).map((month) => ({ month: month.month, users: count(month.users) })),
    },
    topApps: list(raw.topApps).flatMap((item) => {
      const app = text(item.app);
      const share = percent(item.share) ?? 0;
      return app ? [{ app, words: count(item.words), share: Math.min(100, Math.max(0, share)) }] : [];
    }),
    distinctApps: count(raw.distinctApps),
    members: list(raw.members).flatMap((item) => {
      const member = parseMember(item);
      return member ? [member] : [];
    }),
    ...(raw.reason === "no_org" ? { reason: "no_org" as const } : {}),
  };
}

/** The `columns` param in the gateway's order; null when nothing is picked. */
export function teamUsageCsvColumns(selected: Iterable<unknown>): string | null {
  const picked = new Set(selected);
  const columns = TEAM_USAGE_CSV_COLUMNS.filter((column) => picked.has(column));
  return columns.length > 0 ? columns.join(",") : null;
}

/** Query string for team-usage (and its CSV with `columns`); invalid input falls back to 30 days, all apps. */
export function teamUsageSearch(query: unknown, columns?: string | null): string {
  const raw = record(query);
  const params = new URLSearchParams({ range: isTeamUsageRange(raw.range) ? raw.range : "30d" });
  const app = text(raw.app);
  if (app && app.length <= 100) params.set("app", app);
  if (columns) params.set("columns", columns);
  return params.toString();
}

const UTF8_BOM = new Uint8Array([0xef, 0xbb, 0xbf]);

/** Passes the bytes through, starting with a UTF-8 BOM (so Excel reads non-Latin names) unless they already do. */
export async function* withUtf8Bom(source: AsyncIterable<Uint8Array>): AsyncGenerator<Uint8Array> {
  let head = new Uint8Array(0);
  let checked = false;
  for await (const chunk of source) {
    if (checked) {
      yield chunk;
      continue;
    }
    const joined = new Uint8Array(head.length + chunk.length);
    joined.set(head);
    joined.set(chunk, head.length);
    head = joined;
    if (head.length < UTF8_BOM.length) continue;
    checked = true;
    if (!UTF8_BOM.every((byte, index) => head[index] === byte)) yield UTF8_BOM;
    yield head;
  }
  if (checked) return;
  yield UTF8_BOM;
  if (head.length > 0) yield head;
}

/** The file name from a Content-Disposition header (RFC 6266; `filename*` per RFC 5987 wins), made safe for a save dialog. */
export function filenameFromContentDisposition(header: string | null, fallback = "flow-usage.csv"): string {
  let name: string | null = null;
  const extended = header?.match(/filename\*\s*=\s*([^']*)'[^']*'([^;]+)/i);
  if (extended) {
    try {
      name = decodeURIComponent(extended[2].trim().replace(/^"|"$/g, ""));
    } catch {
      name = null;
    }
  }
  if (!name) {
    const plain = header?.match(/(?:^|;)\s*filename\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^;]+))/i);
    name = plain ? (plain[1]?.replace(/\\(.)/g, "$1") ?? plain[2]?.trim() ?? null) : null;
  }
  // eslint-disable-next-line no-control-regex
  const safe = (name ?? "").replace(/[\u0000-\u001f\u007f/\\:]/g, "").replace(/^\.+/, "").trim().slice(0, 200);
  return safe || fallback;
}
