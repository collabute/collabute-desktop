import fallbackCover from "@renderer/assets/routines/fallback.png";
import followUpReminderCover from "@renderer/assets/routines/follow-up-reminder.png";
import fridayWrapCover from "@renderer/assets/routines/friday-wrap.png";
import mondayTeamBriefCover from "@renderer/assets/routines/monday-team-brief.png";
import oneOnOnePrepCover from "@renderer/assets/routines/one-on-one-prep.png";
import preMeetingBriefCover from "@renderer/assets/routines/pre-meeting-brief.png";
import staleCommitmentsCover from "@renderer/assets/routines/stale-commitments.png";
import tomorrowsRundownCover from "@renderer/assets/routines/tomorrows-rundown.png";
import waitingOnCover from "@renderer/assets/routines/waiting-on.png";
import weeklyDigestCover from "@renderer/assets/routines/weekly-digest.png";

export const ROUTINE_COVERS = {
  "pre-meeting-brief": preMeetingBriefCover,
  "one-on-one-prep": oneOnOnePrepCover,
  "weekly-digest": weeklyDigestCover,
  "follow-up-reminder": followUpReminderCover,
  "monday-team-brief": mondayTeamBriefCover,
  "friday-wrap": fridayWrapCover,
  "stale-commitments": staleCommitmentsCover,
  "tomorrows-rundown": tomorrowsRundownCover,
  "waiting-on": waitingOnCover,
  fallback: fallbackCover,
} as const;

export type RoutineCoverId = keyof typeof ROUTINE_COVERS;

export function getRoutineCoverSrc(id: string): string {
  if (id in ROUTINE_COVERS) {
    return ROUTINE_COVERS[id as RoutineCoverId];
  }
  if (id.includes("/") || id.includes(":")) {
    return id;
  }
  return ROUTINE_COVERS.fallback;
}
