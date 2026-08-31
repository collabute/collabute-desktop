import fallbackCover from "@renderer/assets/routines/fallback.png";
import fallbackThumb from "@renderer/assets/routines/fallback-thumb.png";
import followUpReminderCover from "@renderer/assets/routines/follow-up-reminder.png";
import followUpReminderThumb from "@renderer/assets/routines/follow-up-reminder-thumb.png";
import fridayWrapCover from "@renderer/assets/routines/friday-wrap.png";
import fridayWrapThumb from "@renderer/assets/routines/friday-wrap-thumb.png";
import mondayTeamBriefCover from "@renderer/assets/routines/monday-team-brief.png";
import mondayTeamBriefThumb from "@renderer/assets/routines/monday-team-brief-thumb.png";
import oneOnOnePrepCover from "@renderer/assets/routines/one-on-one-prep.png";
import oneOnOnePrepThumb from "@renderer/assets/routines/one-on-one-prep-thumb.png";
import preMeetingBriefCover from "@renderer/assets/routines/pre-meeting-brief.png";
import preMeetingBriefThumb from "@renderer/assets/routines/pre-meeting-brief-thumb.png";
import staleCommitmentsCover from "@renderer/assets/routines/stale-commitments.png";
import staleCommitmentsThumb from "@renderer/assets/routines/stale-commitments-thumb.png";
import tomorrowsRundownCover from "@renderer/assets/routines/tomorrows-rundown.png";
import tomorrowsRundownThumb from "@renderer/assets/routines/tomorrows-rundown-thumb.png";
import waitingOnCover from "@renderer/assets/routines/waiting-on.png";
import waitingOnThumb from "@renderer/assets/routines/waiting-on-thumb.png";
import weeklyDigestCover from "@renderer/assets/routines/weekly-digest.png";
import weeklyDigestThumb from "@renderer/assets/routines/weekly-digest-thumb.png";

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

export const ROUTINE_THUMBS = {
  "pre-meeting-brief": preMeetingBriefThumb,
  "one-on-one-prep": oneOnOnePrepThumb,
  "weekly-digest": weeklyDigestThumb,
  "follow-up-reminder": followUpReminderThumb,
  "monday-team-brief": mondayTeamBriefThumb,
  "friday-wrap": fridayWrapThumb,
  "stale-commitments": staleCommitmentsThumb,
  "tomorrows-rundown": tomorrowsRundownThumb,
  "waiting-on": waitingOnThumb,
  fallback: fallbackThumb,
} as const;

export type RoutineCoverId = keyof typeof ROUTINE_COVERS;

function resolveRoutineAsset(
  id: string,
  assets: Record<RoutineCoverId, string>
): string {
  if (id in assets) {
    return assets[id as RoutineCoverId];
  }
  if (id.includes("/") || id.includes(":")) {
    return id;
  }
  return assets.fallback;
}

export function getRoutineCoverSrc(id: string): string {
  return resolveRoutineAsset(id, ROUTINE_COVERS);
}

export function getRoutineThumbSrc(id: string): string {
  return resolveRoutineAsset(id, ROUTINE_THUMBS);
}
