import type { MeetingStatus } from "@shared/types";

export type BriefingMeetingProvider =
  | "google-meet"
  | "zoom"
  | "teams"
  | "calendar";

export type BriefingMeetingItem = {
  id: string;
  title: string;
  kind: "upcoming" | "completed";
  provider: BriefingMeetingProvider;
  startTime?: string | null;
  endTime?: string | null;
  status?: "PROCESSING" | "TRANSCRIPT_READY" | "COMPLETED" | "FAILED";
  prep?: { mode: "question" | "report" } | null;
};

type BriefingMeetingStatusSnapshot = {
  id: string;
  status?: MeetingStatus | null;
};

export function resolveBriefingMeetingStatus(
  snapshot: BriefingMeetingStatusSnapshot,
  refreshedMeeting?: BriefingMeetingStatusSnapshot | null
): BriefingMeetingItem["status"] {
  if (refreshedMeeting?.id !== snapshot.id)
    return toBriefingStatus(snapshot.status);

  return (
    toBriefingStatus(refreshedMeeting.status) ??
    toBriefingStatus(snapshot.status)
  );
}

function toBriefingStatus(
  status: MeetingStatus | null | undefined
): BriefingMeetingItem["status"] {
  switch (status) {
    case "PROCESSING":
    case "TRANSCRIPT_READY":
    case "COMPLETED":
    case "FAILED":
      return status;
    default:
      return undefined;
  }
}

export function getBriefingMeetingProvider(
  meetingUrl: string | null | undefined
): BriefingMeetingProvider {
  const normalizedUrl = meetingUrl?.trim().toLowerCase();
  if (!normalizedUrl) return "calendar";

  if (normalizedUrl.includes("meet.google.com")) return "google-meet";
  if (normalizedUrl.includes("zoom.us")) return "zoom";
  if (
    normalizedUrl.includes("teams.microsoft.com") ||
    normalizedUrl.includes("teams.live.com")
  ) {
    return "teams";
  }

  return "calendar";
}

export function getBriefingMeetingMeta(
  meeting: BriefingMeetingItem,
  now = new Date()
): string {
  if (meeting.kind === "completed") {
    switch (meeting.status) {
      case "PROCESSING":
        return "Processing";
      case "TRANSCRIPT_READY":
        return "Transcript ready";
      case "FAILED":
        return "Processing failed";
      default:
        return "Completed";
    }
  }

  if (!meeting.startTime) return "Upcoming";
  const start = new Date(meeting.startTime);
  if (Number.isNaN(start.getTime())) return "Upcoming";

  const time = start.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
  const startDay = new Date(
    start.getFullYear(),
    start.getMonth(),
    start.getDate()
  ).getTime();
  const currentDay = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const daysFromNow = Math.round((startDay - currentDay) / 86_400_000);

  if (daysFromNow === 0) return `Today · ${time}`;
  if (daysFromNow === 1) return `Tomorrow · ${time}`;

  const day = start.toLocaleDateString("en-US", { weekday: "short" });
  return `${day} · ${time}`;
}
