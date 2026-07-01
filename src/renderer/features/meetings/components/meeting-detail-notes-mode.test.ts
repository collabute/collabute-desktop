import { describe, expect, it } from "bun:test";
import { handleMeetingDetailTabChange } from "./meeting-detail-notes-mode";

describe("meeting-detail notes split mode transitions", () => {
  it("split on + click AI exits split", () => {
    const result = handleMeetingDetailTabChange(
      {
        activeTab: "notes",
        splitNotesTranscript: true,
      },
      "ai"
    );

    expect(result).toEqual({
      activeTab: "ai",
      splitNotesTranscript: false,
    });
  });

  it("split on + click Overview exits split", () => {
    const result = handleMeetingDetailTabChange(
      {
        activeTab: "notes",
        splitNotesTranscript: true,
      },
      "overview"
    );

    expect(result).toEqual({
      activeTab: "overview",
      splitNotesTranscript: false,
    });
  });

  it("split on + click Notes keeps split", () => {
    const result = handleMeetingDetailTabChange(
      {
        activeTab: "notes",
        splitNotesTranscript: true,
      },
      "notes"
    );

    expect(result).toEqual({
      activeTab: "notes",
      splitNotesTranscript: true,
    });
  });
});
