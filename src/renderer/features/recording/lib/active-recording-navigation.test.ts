import {
  advanceActiveRecordingNavigation,
  type ActiveRecordingNavigationState,
} from "./active-recording-navigation";

describe("active recording navigation", () => {
  it("opens a live meeting once without pulling the user back after they leave", () => {
    const initialState: ActiveRecordingNavigationState = {
      handledMeetingId: null,
    };

    const firstUpdate = advanceActiveRecordingNavigation(initialState, {
      status: "recording",
      meetingId: "meeting-1",
    });

    expect(firstUpdate.meetingIdToOpen).toBe("meeting-1");

    const updateAfterUserLeaves = advanceActiveRecordingNavigation(
      firstUpdate.state,
      {
        status: "recording",
        meetingId: "meeting-1",
      }
    );

    expect(updateAfterUserLeaves.meetingIdToOpen).toBeNull();
    expect(updateAfterUserLeaves.state).toEqual({
      handledMeetingId: "meeting-1",
    });
  });

  it("auto-opens again for the next recording", () => {
    const handled = advanceActiveRecordingNavigation(
      { handledMeetingId: null },
      { status: "recording", meetingId: "meeting-1" }
    );
    const stopped = advanceActiveRecordingNavigation(handled.state, {
      status: "idle",
      meetingId: null,
    });
    const nextRecording = advanceActiveRecordingNavigation(stopped.state, {
      status: "recording",
      meetingId: "meeting-2",
    });

    expect(nextRecording.meetingIdToOpen).toBe("meeting-2");
  });

  it("does not reopen the same meeting after pause and resume", () => {
    const handled = advanceActiveRecordingNavigation(
      { handledMeetingId: null },
      { status: "recording", meetingId: "meeting-1" }
    );
    const paused = advanceActiveRecordingNavigation(handled.state, {
      status: "paused",
      meetingId: "meeting-1",
    });
    const resumed = advanceActiveRecordingNavigation(paused.state, {
      status: "recording",
      meetingId: "meeting-1",
    });

    expect(resumed.meetingIdToOpen).toBeNull();
  });
});
