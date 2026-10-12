import { t } from "@renderer/lib/i18n";
import type { QueryClient } from "@tanstack/react-query";
import { meetingKeys } from "@renderer/hooks/query-keys";
import {
  createDefaultMeetingViewerAccess,
  type MeetingDetail,
} from "@shared/types";

/**
 * Seed a minimal IN_PROGRESS meeting so live transcript can render immediately
 * without waiting on the detail REST fetch.
 */
export function seedOptimisticLiveMeeting(
  queryClient: QueryClient,
  meetingId: string,
  title: string | null
): void {
  const key = meetingKeys.detail(meetingId);
  if (queryClient.getQueryData(key)) return;

  const now = new Date().toISOString();
  const optimistic: MeetingDetail = {
    id: meetingId,
    title: title?.trim() || t("Meeting"),
    source: "MANUAL",
    status: "IN_PROGRESS",
    scheduledStart: null,
    actualStart: now,
    actualEnd: null,
    createdAt: now,
    participantCount: 0,
    taskCount: 0,
    hasTranscription: false,
    mode: "STANDARD",
    viewerAccess: createDefaultMeetingViewerAccess(),
    brief: null,
    participants: [],
    qualityScore: null,
    qualitySignals: null,
  };

  queryClient.setQueryData(key, optimistic);
}
