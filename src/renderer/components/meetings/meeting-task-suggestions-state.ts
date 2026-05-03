import type { MeetingStatus } from "../../../shared/types";

export function shouldRenderMeetingTaskSuggestions(
  meetingStatus: MeetingStatus,
  suggestionCount: number
): boolean {
  return (
    (meetingStatus === "COMPLETED" ||
      meetingStatus === "TRANSCRIPT_READY") &&
    suggestionCount > 0
  );
}
