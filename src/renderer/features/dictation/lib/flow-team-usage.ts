import type { TeamUsage, TeamUsageMember } from "@shared/flow-team-usage";

export type ActiveUsersGranularity = "daily" | "weekly" | "monthly";
export type MemberSort = "words" | "lastActive";

/** Most buckets one chart shows; older ones are cut so bars stay readable. */
export const CHART_LIMITS: Record<ActiveUsersGranularity, number> = { daily: 90, weekly: 52, monthly: 24 };

export interface StackedWeek {
  weekStart: string;
  words: number;
  desktopWords: number;
  mobileWords: number;
  /** Bar heights as a percent of the busiest week. */
  desktopHeight: number;
  mobileHeight: number;
}

export function stackedWeeks(weeks: TeamUsage["wordsByWeek"], limit = CHART_LIMITS.weekly): StackedWeek[] {
  const shown = weeks.slice(-limit);
  const max = Math.max(1, ...shown.map((week) => week.desktopWords + week.mobileWords));
  return shown.map((week) => ({
    ...week,
    desktopHeight: (week.desktopWords / max) * 100,
    mobileHeight: (week.mobileWords / max) * 100,
  }));
}

export interface UsersBar {
  /** `YYYY-MM-DD` (a month's first day for monthly). */
  date: string;
  users: number;
  height: number;
}

export function activeUsersSeries(active: TeamUsage["activeUsers"], granularity: ActiveUsersGranularity): UsersBar[] {
  const rows =
    granularity === "daily"
      ? active.daily.map((row) => ({ date: row.date, users: row.users }))
      : granularity === "weekly"
        ? active.weekly.map((row) => ({ date: row.weekStart, users: row.users }))
        : active.monthly.map((row) => ({ date: `${row.month}-01`, users: row.users }));
  const shown = rows.slice(-CHART_LIMITS[granularity]);
  const max = Math.max(1, ...shown.map((row) => row.users));
  return shown.map((row) => ({ ...row, height: (row.users / max) * 100 }));
}

/** Most words or most recently active first; ties keep the gateway's order. Never-active members go last. */
export function sortMembers(members: readonly TeamUsageMember[], sort: MemberSort, ascending = false): TeamUsageMember[] {
  const direction = ascending ? -1 : 1;
  return members
    .map((member, index) => ({ member, index }))
    .sort((a, b) => {
      if (sort === "lastActive") {
        const left = a.member.lastActive;
        const right = b.member.lastActive;
        if (left !== right) {
          if (!left) return 1;
          if (!right) return -1;
          return (left < right ? 1 : -1) * direction;
        }
      } else if (a.member.words !== b.member.words) {
        return (b.member.words - a.member.words) * direction;
      }
      return a.index - b.index;
    })
    .map(({ member }) => member);
}

/** Members whose name or email contains every word of `query`, ignoring case and accents. */
export function searchMembers(members: readonly TeamUsageMember[], query: string): TeamUsageMember[] {
  const fold = (value: string) => value.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase();
  const terms = fold(query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [...members];
  return members.filter((member) => {
    const haystack = fold(`${member.name ?? ""} ${member.email ?? ""}`);
    return terms.every((term) => haystack.includes(term));
  });
}

/** True when nobody in the org has dictated in the range yet. */
export function isTeamUsageEmpty(usage: TeamUsage): boolean {
  return usage.totals.words === 0 && usage.totals.takes === 0 && usage.totals.activeUsers === 0;
}
