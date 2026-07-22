import type { RecordingStatus } from "@shared/types";

export interface ActiveRecordingNavigationState {
  handledMeetingId: string | null;
}

export interface ActiveRecordingNavigationUpdate {
  state: ActiveRecordingNavigationState;
  meetingIdToOpen: string | null;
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

  if (recording.status !== "recording") {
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
