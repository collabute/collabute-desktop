/**
 * "Your 2026 in Collabute": the year-in-review story. The gateway's
 * GET /api/year-in-review/2026 (meetings, people, talk time, action items, Flow apps) is merged in the main
 * process with this Mac's own Flow word counts, which never leave it.
 *
 * Everything here is pure so the main process, the story and the share posters agree on one set of rules.
 */

import { list, record, text } from "./flow-insights";

export const YEAR_IN_REVIEW_YEAR = 2026;

export type YearInReviewPersona = "listener" | "collaborator" | "driver";

/** GET {gateway}/api/year-in-review/2026?tz=<IANA zone>. */
export interface YearInReview2026 {
  year: 2026;
  timezone: string;
  generatedAt: string;
  meetings: {
    count: number;
    totalMinutes: number;
    averageMinutes: number;
    /** Meetings per month, January first; always 12 entries. */
    perMonth: number[];
    /** 0 = Sunday … 6 = Saturday. */
    busiestWeekday: number | null;
    /** 0–23, local to `timezone`. */
    busiestHour: number | null;
    busiestDay: { date: string; count: number } | null;
    longest: { minutes: number; title: string; date: string } | null;
  };
  people: {
    top: { name: string; meetings: number; minutes: number }[];
    distinct: number;
    newThisYear: number;
  };
  talk: {
    share: number;
    minutesPerMeeting: number;
    persona: YearInReviewPersona;
    meetingsMeasured: number;
  } | null;
  actions: {
    count: number;
    /** source: google_meet, zoom, teams, linear, jira, slack, gmail, calendar, collabute or another app. */
    examples: { title: string; date: string; source: string }[];
  };
  flowApps: {
    since: string;
    words: number;
    apps: { app: string; share: number }[];
    categories: { category: string; share: number }[];
  } | null;
}

/** This Mac's Flow year, from the local per-day word counts (see year-in-review-flow.ts). */
export interface LocalFlowYear {
  words: number;
  minutesSaved: number;
  streak: { length: number; start: string; end: string } | null;
  bestDay: { date: string; words: number } | null;
  /** Words per week, from the first week with words to the last day of the year so far. */
  weekly: number[];
  /** `YYYY-MM-DD` → words, the year only. */
  days: Record<string, number>;
  /** First and last day the counts cover; days outside show as "no data" on the heatmap. */
  coverage: { start: string; end: string } | null;
}

export interface YearInReviewSpeed {
  wpm: number | null;
  /** Share of other users (0–100) who dictate slower. */
  percentile: number | null;
}

/** What `year-in-review:get` returns. */
export interface YearInReviewData {
  server: YearInReview2026 | null;
  flow: LocalFlowYear | null;
  speed: YearInReviewSpeed | null;
  /** True when this is the dev-only sample data, never in a packaged build. */
  sample?: boolean;
}

export const YEAR_IN_REVIEW_CHAPTERS = [
  "opening",
  "hours",
  "peak",
  "longest",
  "people",
  "newfaces",
  "listen",
  "actions",
  "flow",
  "streak",
  "apps",
  "finale",
] as const;

export type YearInReviewChapterId = (typeof YEAR_IN_REVIEW_CHAPTERS)[number];

export function isYearInReviewChapter(
  value: unknown
): value is YearInReviewChapterId {
  return (
    typeof value === "string" &&
    (YEAR_IN_REVIEW_CHAPTERS as readonly string[]).includes(value)
  );
}

/** The spec's thresholds: a chapter only plays when its number is worth showing. */
export const YEAR_IN_REVIEW_THRESHOLDS = {
  meetings: 5,
  people: 3,
  newPeople: 5,
  actions: 5,
  flowWords: 500,
  streakDays: 3,
  appWords: 200,
  /** Phase 0: talk share is measured by text and only trusted over a few meetings. */
  talkMeetings: 3,
} as const;

/** The chapters this user's data supports, in story order. Opening and finale always play. */
export function yearInReviewChapters(
  data: YearInReviewData
): YearInReviewChapterId[] {
  const server = data.server;
  const flow = data.flow;
  const T = YEAR_IN_REVIEW_THRESHOLDS;
  const meetings = (server?.meetings.count ?? 0) >= T.meetings;
  const shows: Record<YearInReviewChapterId, boolean> = {
    opening: true,
    // Under an hour would read "0 hours in the room".
    hours: meetings && (server?.meetings.totalMinutes ?? 0) >= 60,
    peak:
      meetings &&
      (server?.meetings.perMonth.some((count) => count > 0) ?? false),
    longest: meetings && (server?.meetings.longest?.minutes ?? 0) > 0,
    people:
      (server?.people.distinct ?? 0) >= T.people &&
      (server?.people.top.length ?? 0) > 0,
    newfaces: (server?.people.newThisYear ?? 0) >= T.newPeople,
    listen: !!server?.talk && server.talk.meetingsMeasured >= T.talkMeetings,
    actions: (server?.actions.count ?? 0) >= T.actions,
    flow: (flow?.words ?? 0) >= T.flowWords,
    streak: (flow?.streak?.length ?? 0) >= T.streakDays,
    apps:
      !!server?.flowApps &&
      server.flowApps.words >= T.appWords &&
      server.flowApps.apps.length > 0,
    finale: true,
  };
  return YEAR_IN_REVIEW_CHAPTERS.filter((id) => shows[id]);
}

/** "Maya Rodriguez" → "M.R."; one name → "M."; an email → its first letter. Never the name itself. */
export function initialsOf(name: string): string {
  const words = name
    .replace(/@.*$/, "")
    .split(/[\s._-]+/u)
    .map((word) => word.replace(/[^\p{L}\p{N}]/gu, ""))
    .filter(Boolean);
  if (words.length === 0) return "?";
  const picked =
    words.length === 1 ? [words[0]] : [words[0], words[words.length - 1]];
  return picked
    .map((word) => `${Array.from(word)[0]!.toLocaleUpperCase()}.`)
    .join("");
}

/** Two letters for an avatar: "Maya Rodriguez" → "MR". */
export function avatarInitials(name: string): string {
  return initialsOf(name).replace(/\./g, "").slice(0, 2);
}

export function personaFor(share: number): YearInReviewPersona {
  if (share < 0.3) return "listener";
  if (share <= 0.55) return "collaborator";
  return "driver";
}

// ---- Parsing the gateway's response ----

const DATE = /^\d{4}-\d{2}-\d{2}/;

function num(value: unknown): number {
  const n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) ? Math.max(0, n) : 0;
}

function whole(value: unknown): number {
  return Math.round(num(value));
}

function nullableWhole(value: unknown, max: number): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const n = Math.round(value);
  return n >= 0 && n <= max ? n : null;
}

function share(value: unknown): number {
  return Math.min(1, num(value));
}

function date(value: unknown): string | null {
  return typeof value === "string" && DATE.test(value)
    ? value.slice(0, 10)
    : null;
}

function isPersona(value: unknown): value is YearInReviewPersona {
  return value === "listener" || value === "collaborator" || value === "driver";
}

/** Reads the gateway's response; anything malformed becomes null or zero, never a throw. */
export function parseYearInReview2026(value: unknown): YearInReview2026 | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = record(value);
  if (raw.year !== undefined && Number(raw.year) !== YEAR_IN_REVIEW_YEAR)
    return null;
  const meetings = record(raw.meetings);
  const people = record(raw.people);
  const actions = record(raw.actions);
  const perMonth = Array.from({ length: 12 }, (_, i) =>
    whole(Array.isArray(meetings.perMonth) ? meetings.perMonth[i] : 0)
  );
  const busiestDay = record(meetings.busiestDay);
  const busiestDayDate = date(busiestDay.date);
  const longest = record(meetings.longest);
  const longestMinutes = whole(longest.minutes);
  const talk =
    raw.talk && typeof raw.talk === "object" ? record(raw.talk) : null;
  const flowApps =
    raw.flowApps && typeof raw.flowApps === "object"
      ? record(raw.flowApps)
      : null;
  const talkShare = talk ? share(talk.share) : 0;

  return {
    year: YEAR_IN_REVIEW_YEAR,
    timezone: text(raw.timezone) ?? "UTC",
    generatedAt: text(raw.generatedAt) ?? "",
    meetings: {
      count: whole(meetings.count),
      totalMinutes: whole(meetings.totalMinutes),
      averageMinutes: whole(meetings.averageMinutes),
      perMonth,
      busiestWeekday: nullableWhole(meetings.busiestWeekday, 6),
      busiestHour: nullableWhole(meetings.busiestHour, 23),
      busiestDay: busiestDayDate
        ? { date: busiestDayDate, count: whole(busiestDay.count) }
        : null,
      longest:
        longestMinutes > 0
          ? {
              minutes: longestMinutes,
              title: text(longest.title) ?? "",
              date: date(longest.date) ?? "",
            }
          : null,
    },
    people: {
      top: list(people.top)
        .flatMap((person) => {
          const name = text(person.name);
          return name
            ? [
                {
                  name,
                  meetings: whole(person.meetings),
                  minutes: whole(person.minutes),
                },
              ]
            : [];
        })
        .slice(0, 5),
      distinct: whole(people.distinct),
      newThisYear: whole(people.newThisYear),
    },
    talk: talk
      ? {
          share: talkShare,
          minutesPerMeeting: whole(talk.minutesPerMeeting),
          persona: isPersona(talk.persona)
            ? talk.persona
            : personaFor(talkShare),
          meetingsMeasured: whole(talk.meetingsMeasured),
        }
      : null,
    actions: {
      count: whole(actions.count),
      examples: list(actions.examples)
        .flatMap((item) => {
          const title = text(item.title);
          return title
            ? [
                {
                  title,
                  date: date(item.date) ?? "",
                  source: text(item.source) ?? "collabute",
                },
              ]
            : [];
        })
        .slice(0, 5),
    },
    flowApps: flowApps
      ? {
          since: date(flowApps.since) ?? "2026-11-11",
          words: whole(flowApps.words),
          apps: list(flowApps.apps)
            .flatMap((item) => {
              const app = text(item.app);
              return app ? [{ app, share: share(item.share) }] : [];
            })
            .slice(0, 5),
          // Most words are "other" (Phase 0), which says nothing about where they went.
          categories: list(flowApps.categories).flatMap((item) => {
            const category = text(item.category);
            return category && category !== "other"
              ? [{ category, share: share(item.share) }]
              : [];
          }),
        }
      : null,
  };
}

// ---- Share posters ----

/** One stat on a poster. `value` is a number, initials, a persona, a month index or an app name: never a title. */
export type PosterStat =
  | { kind: "hours"; value: number }
  | { kind: "meetings"; value: number }
  | { kind: "people"; value: number }
  | { kind: "newPeople"; value: number }
  | { kind: "flowWords"; value: number }
  | { kind: "hoursSaved"; value: number }
  | { kind: "wpm"; value: number }
  | { kind: "actions"; value: number }
  | { kind: "actionsPerMeeting"; value: number }
  | { kind: "streak"; value: number }
  | { kind: "bestDayWords"; value: number }
  | { kind: "busiestMonth"; value: number }
  | { kind: "peakMeetings"; value: number }
  | { kind: "longestMinutes"; value: number }
  | { kind: "busiestDayMeetings"; value: number }
  | { kind: "topPerson"; initials: string; hours: number }
  | { kind: "persona"; value: YearInReviewPersona; share: number }
  | { kind: "appShare"; app: string; value: number };

/**
 * Everything a share poster shows. Built here, from numbers only, so the rules hold wherever it's drawn:
 * other people become initials, meeting titles and action-item text never appear, and app names are text
 * (no third-party logos).
 */
export interface PosterSpec {
  chapter: YearInReviewChapterId;
  /** Values the headline needs. */
  headline: {
    hours?: number;
    month?: number;
    minutes?: number;
    people?: number;
    newPeople?: number;
    persona?: YearInReviewPersona;
    actions?: number;
    words?: number;
    days?: number;
    app?: string;
  };
  stats: PosterStat[];
  /** Two columns (the summary's 2×2) or one. */
  columns: 1 | 2;
}

function hoursOf(minutes: number): number {
  return Math.round(minutes / 60);
}

function peakMonth(perMonth: number[]): number {
  let best = 0;
  perMonth.forEach((count, i) => {
    if (count > perMonth[best]!) best = i;
  });
  return best;
}

/**
 * The finale's 2×2: hours, people, Flow words, action items. Only numbers whose chapter would play are
 * used, so a light user's poster falls back to Flow stats instead of showing "2 hours in meetings".
 */
export function summaryStats(data: YearInReviewData): PosterStat[] {
  const s = data.server;
  const T = YEAR_IN_REVIEW_THRESHOLDS;
  const meetings = !!s && s.meetings.count >= T.meetings;
  const flow = data.flow && data.flow.words >= T.flowWords ? data.flow : null;
  const candidates: (PosterStat | null)[] = [
    s && meetings && s.meetings.totalMinutes >= 60
      ? { kind: "hours", value: hoursOf(s.meetings.totalMinutes) }
      : null,
    s && s.people.distinct >= T.people
      ? { kind: "people", value: s.people.distinct }
      : null,
    flow ? { kind: "flowWords", value: flow.words } : null,
    s && s.actions.count >= T.actions
      ? { kind: "actions", value: s.actions.count }
      : null,
    s && meetings ? { kind: "meetings", value: s.meetings.count } : null,
    flow?.streak && flow.streak.length >= T.streakDays
      ? { kind: "streak", value: flow.streak.length }
      : null,
    flow && flow.minutesSaved >= 60
      ? { kind: "hoursSaved", value: hoursOf(flow.minutesSaved) }
      : null,
    flow && data.speed?.wpm
      ? { kind: "wpm", value: Math.round(data.speed.wpm) }
      : null,
    flow?.bestDay ? { kind: "bestDayWords", value: flow.bestDay.words } : null,
  ];
  return candidates
    .filter((stat): stat is PosterStat => stat !== null)
    .slice(0, 4);
}

/** The poster for one chapter. Returns null when the data can't support it. */
export function buildPosterSpec(
  chapter: YearInReviewChapterId,
  data: YearInReviewData
): PosterSpec | null {
  const s = data.server;
  const flow = data.flow;
  const summary = (): PosterSpec => {
    const stats = summaryStats(data);
    return { chapter, headline: {}, stats, columns: stats.length >= 2 ? 2 : 1 };
  };
  switch (chapter) {
    case "opening":
    case "finale":
      return summary();
    case "hours":
      if (!s || s.meetings.totalMinutes < 60) return null;
      return {
        chapter,
        headline: { hours: hoursOf(s.meetings.totalMinutes) },
        stats: [
          { kind: "meetings", value: s.meetings.count },
          { kind: "hours", value: hoursOf(s.meetings.totalMinutes) },
        ],
        columns: 2,
      };
    case "peak": {
      if (!s) return null;
      const month = peakMonth(s.meetings.perMonth);
      return {
        chapter,
        headline: { month },
        stats: [
          { kind: "busiestMonth", value: month },
          { kind: "peakMeetings", value: s.meetings.perMonth[month] ?? 0 },
        ],
        columns: 2,
      };
    }
    case "longest": {
      if (!s?.meetings.longest) return null;
      const stats: PosterStat[] = [
        { kind: "longestMinutes", value: s.meetings.longest.minutes },
      ];
      if (s.meetings.busiestDay)
        stats.push({
          kind: "busiestDayMeetings",
          value: s.meetings.busiestDay.count,
        });
      return {
        chapter,
        headline: { minutes: s.meetings.longest.minutes },
        stats,
        columns: 2,
      };
    }
    case "people": {
      const top = s?.people.top[0];
      if (!s || !top) return null;
      return {
        chapter,
        headline: {},
        stats: [
          {
            kind: "topPerson",
            initials: initialsOf(top.name),
            hours: hoursOf(top.minutes),
          },
          { kind: "people", value: s.people.distinct },
        ],
        columns: 2,
      };
    }
    case "newfaces":
      if (!s) return null;
      return {
        chapter,
        headline: {
          people: s.people.distinct,
          newPeople: s.people.newThisYear,
        },
        stats: [
          { kind: "people", value: s.people.distinct },
          { kind: "newPeople", value: s.people.newThisYear },
        ],
        columns: 2,
      };
    case "listen":
      if (!s?.talk) return null;
      return {
        chapter,
        headline: { persona: s.talk.persona },
        stats: [
          { kind: "persona", value: s.talk.persona, share: s.talk.share },
        ],
        columns: 1,
      };
    case "actions": {
      if (!s) return null;
      const stats: PosterStat[] = [{ kind: "actions", value: s.actions.count }];
      if (s.meetings.count > 0) {
        stats.push({
          kind: "actionsPerMeeting",
          value: Math.round((s.actions.count / s.meetings.count) * 10) / 10,
        });
      }
      return {
        chapter,
        headline: { actions: s.actions.count },
        stats,
        columns: 2,
      };
    }
    case "flow": {
      if (!flow) return null;
      const stats: PosterStat[] = [{ kind: "flowWords", value: flow.words }];
      if (flow.minutesSaved >= 60)
        stats.push({ kind: "hoursSaved", value: hoursOf(flow.minutesSaved) });
      else if (data.speed?.wpm)
        stats.push({ kind: "wpm", value: Math.round(data.speed.wpm) });
      return { chapter, headline: { words: flow.words }, stats, columns: 2 };
    }
    case "streak": {
      if (!flow?.streak) return null;
      const stats: PosterStat[] = [
        { kind: "streak", value: flow.streak.length },
      ];
      if (flow.bestDay)
        stats.push({ kind: "bestDayWords", value: flow.bestDay.words });
      return {
        chapter,
        headline: { days: flow.streak.length },
        stats,
        columns: 2,
      };
    }
    case "apps": {
      const top = s?.flowApps?.apps[0];
      if (!top) return null;
      return {
        chapter,
        headline: { app: top.app },
        stats: [
          {
            kind: "appShare",
            app: top.app,
            value: Math.round(top.share * 100),
          },
        ],
        columns: 1,
      };
    }
  }
}

/** Validates a poster spec that crossed IPC (the poster window gets it back from main). */
export function isPosterSpec(value: unknown): value is PosterSpec {
  const raw = record(value);
  return (
    isYearInReviewChapter(raw.chapter) &&
    Array.isArray(raw.stats) &&
    (raw.columns === 1 || raw.columns === 2)
  );
}

// ---- When the entry points show ----

/** Home's banner shows through Jan 15, 2027 (local time). */
export const YEAR_IN_REVIEW_BANNER_UNTIL = new Date(2027, 0, 16);
/** Settings keeps its entry through Jan 31, 2027 (local time). */
export const YEAR_IN_REVIEW_SETTINGS_UNTIL = new Date(2027, 1, 1);

export function yearInReviewBannerVisible(now: Date): boolean {
  return now.getTime() < YEAR_IN_REVIEW_BANNER_UNTIL.getTime();
}

export function yearInReviewSettingsVisible(now: Date): boolean {
  return now.getTime() < YEAR_IN_REVIEW_SETTINGS_UNTIL.getTime();
}

// ---- Sharing ----

export type YearInReviewShareAction = "copy" | "save";

export type YearInReviewShareResult =
  | { ok: true }
  | { ok: false; error: "canceled" | "unavailable" | "failed" };

/** The poster image: a 9:16 story, made on the Mac. */
export const POSTER_WIDTH = 1080;
export const POSTER_HEIGHT = 1920;
