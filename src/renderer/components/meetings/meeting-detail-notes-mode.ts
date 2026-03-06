export type MeetingDetailTab = "overview" | "notes" | "ai" | "transcript";

export interface MeetingDetailModeState {
  activeTab: MeetingDetailTab;
  splitNotesTranscript: boolean;
}

export function handleMeetingDetailTabChange(
  current: MeetingDetailModeState,
  requestedTab: MeetingDetailTab
): MeetingDetailModeState {
  if (!current.splitNotesTranscript) {
    return {
      activeTab: requestedTab,
      splitNotesTranscript: false,
    };
  }

  if (requestedTab === "overview" || requestedTab === "ai") {
    return {
      activeTab: requestedTab,
      splitNotesTranscript: false,
    };
  }

  return {
    activeTab: "notes",
    splitNotesTranscript: true,
  };
}
