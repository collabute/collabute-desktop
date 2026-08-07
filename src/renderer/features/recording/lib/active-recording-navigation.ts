import type { RecordingStatus } from "@shared/types";

export interface ActiveRecordingNavigationState {
  handledMeetingId: string | null;
}

export interface ActiveRecordingNavigationUpdate {
  state: ActiveRecordingNavigationState;
  meetingIdToOpen: string | null;
}

function canOpenLiveMeeting(status: RecordingStatus): boolean {
  // Navigate as soon as quickStart returns a meetingId (still "starting"),
  // so the transcript surface appears before audio/WS finish connecting.
  return status === "starting" || status === "recording";
}

export function advanceActiveRecordingNavigation(
  state: ActiveRecordingNavigationState,
  recording: {
    status: RecordingStatus;
    meetingId: string | null;
  }
): ActiveRecordingNavigationUpdate {
  if (recording.status === "idle") {
    return {
      state: { handledMeetingId: null },
      meetingIdToOpen: null,
    };
  }

  if (!canOpenLiveMeeting(recording.status)) {
    return { state, meetingIdToOpen: null };
  }

  if (!recording.meetingId || state.handledMeetingId === recording.meetingId) {
    return { state, meetingIdToOpen: null };
  }

  return {
    state: { handledMeetingId: recording.meetingId },
    meetingIdToOpen: recording.meetingId,
  };
}
