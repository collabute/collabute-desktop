/**
 * The mockup's made-up user, for reviewing the story without real data. Dev builds only: the main process
 * never returns it from a packaged app.
 */

import {
  computeLocalFlowYear,
  dayKeyOf,
  dayNumber,
} from "./year-in-review-flow";
import type { YearInReview2026, YearInReviewData } from "./year-in-review";

/** The mockup's seeded random numbers, so every chapter agrees with it. */
function rng(seed: number): () => number {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SAMPLE_WORDS = 148_920;

function sampleDays(): Record<string, number> {
  const r = rng(20261202);
  const start = dayNumber("2026-03-03")!;
  const today = dayNumber("2026-12-02")!;
  const first = dayNumber("2026-01-01")!;
  const raw: Record<string, number> = {};
  for (let day = first; day <= dayNumber("2026-12-31")!; day += 1) {
    const idx = day - first;
    if (day < start || day > today) continue;
    const key = dayKeyOf(day);
    const month = Number(key.slice(5, 7)) - 1;
    const date = Number(key.slice(8, 10));
    const weekday = new Date(day * 86_400_000).getUTCDay();
    const weekend = weekday === 0 || weekday === 6;
    const growth = 0.55 + 0.9 * (idx / 365);
    let words = weekend
      ? r() < 0.55
        ? 0
        : 80 + r() * 300
      : r() < 0.16
        ? 0
        : (300 + r() * 900) * growth;
    if (month === 9 && date >= 6 && date <= 28 && words === 0)
      words = 260 + r() * 400;
    if (month === 9 && (date === 5 || date === 29)) words = 0;
    if (month === 10 && date === 19) words = 2600;
    raw[key] = words;
  }
  const sum = Object.values(raw).reduce((total, words) => total + words, 0);
  const days: Record<string, number> = {};
  for (const [key, words] of Object.entries(raw)) {
    if (words > 0) days[key] = Math.round((words * SAMPLE_WORDS) / sum);
  }
  return days;
}

const SAMPLE_SERVER: YearInReview2026 = {
  year: 2026,
  timezone: "Europe/London",
  generatedAt: "2026-12-02T09:00:00.000Z",
  meetings: {
    count: 486,
    totalMinutes: 312 * 60,
    averageMinutes: 38,
    perMonth: [28, 34, 41, 38, 44, 39, 22, 31, 47, 61, 52, 49],
    busiestWeekday: 2,
    busiestHour: 10,
    busiestDay: { date: "2026-03-18", count: 9 },
    longest: { minutes: 192, title: "Q3 planning offsite", date: "2026-07-09" },
  },
  people: {
    top: [
      { name: "Maya Rodriguez", meetings: 88, minutes: 61 * 60 },
      { name: "Daniel Okafor", meetings: 72, minutes: 49 * 60 },
      { name: "Priya Shah", meetings: 64, minutes: 40 * 60 },
      { name: "Tom Becker", meetings: 51, minutes: 33 * 60 },
      { name: "Lena Park", meetings: 46, minutes: 28 * 60 },
    ],
    distinct: 214,
    newThisYear: 97,
  },
  talk: {
    share: 0.38,
    minutesPerMeeting: 15,
    persona: "collaborator",
    meetingsMeasured: 212,
  },
  actions: {
    count: 1284,
    examples: [
      {
        title: "Standup: 3 action items, one bug",
        date: "2026-10-14",
        source: "google_meet",
      },
      {
        title: "ENG-482 filed from Priya's report",
        date: "2026-10-14",
        source: "linear",
      },
      {
        title: "Recap sent to the Acme team",
        date: "2026-11-03",
        source: "gmail",
      },
      {
        title: "Launch status posted to #launch",
        date: "2026-11-19",
        source: "slack",
      },
      {
        title: "Follow-up booked with Daniel",
        date: "2026-11-21",
        source: "calendar",
      },
    ],
  },
  flowApps: {
    since: "2026-11-11",
    words: 21_400,
    apps: [
      { app: "Slack", share: 0.34 },
      { app: "Cursor", share: 0.22 },
      { app: "Gmail", share: 0.18 },
      { app: "Claude", share: 0.14 },
      { app: "Notion", share: 0.12 },
    ],
    categories: [
      { category: "work_message", share: 0.41 },
      { category: "ai_prompt", share: 0.27 },
      { category: "email", share: 0.18 },
    ],
  },
};

export const SAMPLE_USER_FIRST_NAME = "Sam";

/** The mockup's numbers: 486 meetings, 214 people, 148,920 Flow words, a 23-day streak. */
export function sampleYearInReview(_now: Date = new Date()): YearInReviewData {
  const days = sampleDays();
  const flow = computeLocalFlowYear({
    stats: { totalWords: 0, sessions: 0, days },
    today: "2026-12-02",
    year: 2026,
  });
  return {
    server: structuredClone(SAMPLE_SERVER),
    flow,
    speed: { wpm: 172, percentile: 84 },
    sample: true,
  };
}
