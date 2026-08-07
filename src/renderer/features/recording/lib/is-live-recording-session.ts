import type { RecordingStatus } from "@shared/types";

/** Statuses where the live transcript surface should stay mounted. */
export function isLiveRecordingSession(
  status: RecordingStatus | null | undefined
): boolean {
  return status === "starting" || status === "recording" || status === "paused";
}

export function isLiveRecordingForMeeting(
  recording: {
    status: RecordingStatus;
    meetingId: string | null;
  } | null,
  meetingId: string | null | undefined
): boolean {
  if (!recording || !meetingId) return false;
  return (
    isLiveRecordingSession(recording.status) &&
    recording.meetingId === meetingId
  );
}
