import { getIntlLocale, t } from "@renderer/lib/i18n";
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

/** Days between the starts of `date`'s day and `now`'s day. */
function daysFrom(date: Date, now: Date): number {
  const startOf = (d: Date) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.round((startOf(date) - startOf(now)) / 86_400_000);
}

function needsYouSentence(count: number): string | null {
  if (count <= 0) return null;
  return count === 1
    ? t("One thing needs you.")
    : t("{count} things need you.", { count });
}

function nextMeetingSentence(
  title: string,
  startTime: Date,
  now: Date,
  formatTime: (date: Date) => string
): string {
  const time = formatTime(startTime);
  const days = daysFrom(startTime, now);
  if (days <= 0) return t("Next up: {title} at {time}.", { title, time });
  if (days === 1) {
    return t("Next up: {title} tomorrow at {time}.", { title, time });
  }
  const day = startTime.toLocaleDateString(getIntlLocale(), {
    weekday: "long",
  });
  return t("Next up: {title} {day} at {time}.", { title, day, time });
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
    ? t("{title} is happening now.", { title: liveMeeting.title })
    : nextMeeting
      ? nextMeetingSentence(
          nextMeeting.title,
          nextMeeting.startTime,
          now,
          formatTime
        )
      : null;

  if (needs) {
    return {
      turn: t("Here's what moved."),
      lede: [needs, meeting].filter(Boolean).join(" "),
    };
  }

  if (meeting) {
    return { turn: t("Here's what's ahead."), lede: meeting };
  }

  return {
    turn: phase === "night" ? t("All quiet tonight.") : t("All quiet for now."),
    lede: t(
      "Ask anything below, or start a recording when your next call begins."
    ),
  };
}
