import { t } from "@renderer/lib/i18n";

export type DayPhase = "dawn" | "morning" | "afternoon" | "evening" | "night";

/** Hour each phase starts, in local time. Night wraps past midnight. */
const PHASE_STARTS: ReadonlyArray<{ phase: DayPhase; hour: number }> = [
  { phase: "dawn", hour: 5 },
  { phase: "morning", hour: 8 },
  { phase: "afternoon", hour: 12 },
  { phase: "evening", hour: 17 },
  { phase: "night", hour: 20 },
];

export function getDayPhase(date: Date): DayPhase {
  const hour = date.getHours();
  let current: DayPhase = "night";
  for (const { phase, hour: start } of PHASE_STARTS) {
    if (hour >= start) current = phase;
  }
  return current;
}

/** Milliseconds until the next phase begins (at least one second). */
export function msUntilNextDayPhase(date: Date): number {
  const next = new Date(date);
  next.setMinutes(0, 0, 0);
  const hour = date.getHours();
  const upcoming = PHASE_STARTS.find(({ hour: start }) => start > hour);
  if (upcoming) {
    next.setHours(upcoming.hour);
  } else {
    next.setDate(next.getDate() + 1);
    next.setHours(PHASE_STARTS[0].hour);
  }
  return Math.max(1000, next.getTime() - date.getTime());
}

export function getGreeting(date: Date): string {
  const hour = date.getHours();
  if (hour < 5) return t("Working late");
  if (hour < 12) return t("Good morning");
  if (hour < 17) return t("Good afternoon");
  return t("Good evening");
}
