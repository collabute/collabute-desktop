/** Flow milestone nudges: which lifetime word count or streak to celebrate, once each. */

/** Lifetime Flow words worth a nudge. */
export const WORD_MILESTONES = [
  1_000, 2_000, 5_000, 10_000, 25_000, 50_000, 100_000, 250_000, 500_000, 1_000_000,
] as const;
/** Days in a row worth a nudge. */
export const STREAK_MILESTONES = [3, 7, 14, 30, 60, 100, 180, 365] as const;
/** The gateway's FLOW_ACTIVATION_WORDS: a referral unlocks once the referred person dictates this many. */
export const REFERRAL_UNLOCK_WORDS = 2_000;

export type FlowMilestoneKind = "words" | "streak";

export interface FlowMilestone {
  kind: FlowMilestoneKind;
  value: number;
  /** The words milestone that crossed the referral unlock (alone or with higher ones). */
  referralUnlocked: boolean;
}

export interface FlowMilestoneProgress {
  totalWords: number;
  streak: number;
  /** False while the streak runs through yesterday and today has no dictation yet. */
  dictatedToday: boolean;
}

export interface FlowMilestoneDecision {
  milestone: FlowMilestone | null;
  /** Every milestone key shown (or skipped) so far; store this. */
  shown: string[];
}

const DAY_MS = 86_400_000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function milestoneKey(kind: FlowMilestoneKind, value: number): string {
  return `${kind}:${value}`;
}

function previousDay(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) - DAY_MS).toISOString().slice(0, 10);
}

/**
 * Days in a row with dictation, on local `YYYY-MM-DD` dates. The run ends today,
 * or yesterday while today has no dictation yet.
 */
export function currentStreak(activeDays: Iterable<string>, today: string): number {
  const days = new Set(activeDays);
  let day = days.has(today) ? today : previousDay(today);
  let streak = 0;
  while (days.has(day)) {
    streak += 1;
    day = previousDay(day);
  }
  return streak;
}

/**
 * Lifetime words and streak from the gateway's insights only. They are counted
 * per user and the way the referral unlock counts them; this Mac's own counts
 * are shared by every account on it and counted differently.
 */
export function milestoneProgress(
  insights: { totalWords: number; days: { date: string; words: number }[]; streak: { current: number } },
  today: string
): FlowMilestoneProgress {
  const active = insights.days.filter((day) => DATE.test(day.date) && day.words > 0).map((day) => day.date);
  return {
    totalWords: insights.totalWords,
    streak: Math.max(currentStreak(active, today), insights.streak.current),
    dictatedToday: active.includes(today),
  };
}

/**
 * The one milestone to show now. `shown` null means nothing was stored yet:
 * everything already reached is recorded silently so updating the app doesn't
 * celebrate old milestones. A words milestone wins over a streak one; within a
 * kind the highest newly reached wins and the lower ones are skipped for good.
 */
export function nextMilestone(
  progress: Pick<FlowMilestoneProgress, "totalWords" | "streak">,
  shown: readonly string[] | null
): FlowMilestoneDecision {
  const reachedWords = WORD_MILESTONES.filter((value) => value <= progress.totalWords);
  const reachedStreak = STREAK_MILESTONES.filter((value) => value <= progress.streak);
  if (shown === null) {
    return {
      milestone: null,
      shown: [
        ...reachedWords.map((value) => milestoneKey("words", value)),
        ...reachedStreak.map((value) => milestoneKey("streak", value)),
      ],
    };
  }
  const seen = new Set(shown);
  for (const [kind, reached] of [
    ["words", reachedWords],
    ["streak", reachedStreak],
  ] as const) {
    const pending = reached.filter((value) => !seen.has(milestoneKey(kind, value)));
    if (pending.length === 0) continue;
    return {
      milestone: {
        kind,
        value: Math.max(...pending),
        referralUnlocked: kind === "words" && pending.includes(REFERRAL_UNLOCK_WORDS),
      },
      shown: [...shown, ...pending.map((value) => milestoneKey(kind, value))],
    };
  }
  return { milestone: null, shown: [...shown] };
}

/**
 * The referral line at the 2,000-word milestone. "unlocked" only when a referral
 * fetch made after the milestone shows the user's own gift (the gateway grants
 * it, so the card never claims a reward the gateway didn't give). "invite" for
 * everyone else, "wait" until that fetch is back.
 */
export function referralMessage(
  state: { gifts: { role: "referrer" | "referred" }[] } | null | undefined,
  fresh: boolean
): "unlocked" | "invite" | "wait" {
  if (!fresh) return "wait";
  return state?.gifts.some((gift) => gift.role === "referred") ? "unlocked" : "invite";
}

/** Reads the stored list; anything that isn't a list of strings reads as never stored. */
export function parseShownMilestones(raw: string | null): string[] | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : null;
  } catch {
    return null;
  }
}
