import fallbackCover from "@renderer/assets/routines/fallback.webp";
import fallbackThumb from "@renderer/assets/routines/fallback-thumb.webp";
import followUpReminderCover from "@renderer/assets/routines/follow-up-reminder.webp";
import followUpReminderThumb from "@renderer/assets/routines/follow-up-reminder-thumb.webp";
import fridayWrapCover from "@renderer/assets/routines/friday-wrap.webp";
import fridayWrapThumb from "@renderer/assets/routines/friday-wrap-thumb.webp";
import mondayTeamBriefCover from "@renderer/assets/routines/monday-team-brief.webp";
import mondayTeamBriefThumb from "@renderer/assets/routines/monday-team-brief-thumb.webp";
import oneOnOnePrepCover from "@renderer/assets/routines/one-on-one-prep.webp";
import oneOnOnePrepThumb from "@renderer/assets/routines/one-on-one-prep-thumb.webp";
import preMeetingBriefCover from "@renderer/assets/routines/pre-meeting-brief.webp";
import preMeetingBriefThumb from "@renderer/assets/routines/pre-meeting-brief-thumb.webp";
import staleCommitmentsCover from "@renderer/assets/routines/stale-commitments.webp";
import staleCommitmentsThumb from "@renderer/assets/routines/stale-commitments-thumb.webp";
import tomorrowsRundownCover from "@renderer/assets/routines/tomorrows-rundown.webp";
import tomorrowsRundownThumb from "@renderer/assets/routines/tomorrows-rundown-thumb.webp";
import waitingOnCover from "@renderer/assets/routines/waiting-on.webp";
import waitingOnThumb from "@renderer/assets/routines/waiting-on-thumb.webp";
import weeklyDigestCover from "@renderer/assets/routines/weekly-digest.webp";
import weeklyDigestThumb from "@renderer/assets/routines/weekly-digest-thumb.webp";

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
