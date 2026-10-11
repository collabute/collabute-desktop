import type { DayPhase } from "./day-phase";

export interface HomeSummaryInput {
  phase: DayPhase;
  /** Briefing cards waiting on the user. */
  needsYouCount: number;
  /** The next meeting that hasn't started yet, if any. */
  nextMeeting?: { title: string; startTime: Date } | null;
  /** A meeting happening right now, if any. */
  liveMeeting?: { title: string } | null;
  formatTime: (date: Date) => string;
  now: Date;
}

export interface HomeSummary {
  /** Italic second line of the greeting. */
  turn: string;
  lede: string;
}

function dayWord(date: Date, now: Date): string | null {
  const startOf = (d: Date) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(date) - startOf(now)) / 86_400_000);
  if (days <= 0) return null;
  if (days === 1) return "tomorrow";
  return date.toLocaleDateString("en-US", { weekday: "long" });
}

function needsYouSentence(count: number): string | null {
  if (count <= 0) return null;
  return count === 1 ? "One thing needs you." : `${count} things need you.`;
}

export function buildHomeSummary({
  phase,
  needsYouCount,
  nextMeeting,
  liveMeeting,
  formatTime,
  now,
}: HomeSummaryInput): HomeSummary {
  const needs = needsYouSentence(needsYouCount);
  const meeting = liveMeeting
    ? `${liveMeeting.title} is happening now.`
    : nextMeeting
      ? `Next up: ${nextMeeting.title} ${[
          dayWord(nextMeeting.startTime, now),
          `at ${formatTime(nextMeeting.startTime)}`,
        ]
          .filter(Boolean)
          .join(" ")}.`
      : null;

  if (needs) {
    return {
      turn: "Here's what moved.",
      lede: [needs, meeting].filter(Boolean).join(" "),
    };
  }

  if (meeting) {
    return { turn: "Here's what's ahead.", lede: meeting };
  }

  return {
    turn: phase === "night" ? "All quiet tonight." : "All quiet for now.",
    lede: "Ask anything below, or start a recording when your next call begins.",
  };
}
