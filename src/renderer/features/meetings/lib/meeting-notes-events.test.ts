import { describe, expect, it } from "bun:test";
import { meetingNotesChangeFromToolResult } from "./meeting-notes-events";

describe("meetingNotesChangeFromToolResult", () => {
  it("announces a successful addMeetingNote with its meeting id", () => {
    expect(
      meetingNotesChangeFromToolResult({
        name: "addMeetingNote",
        result: { type: "unknown", ok: true, meetingId: "m-1", noteLength: 12 },
      })
    ).toEqual({ meetingId: "m-1" });
  });

  it("announces without a meeting id when the result lacks one", () => {
    expect(
      meetingNotesChangeFromToolResult({
        name: "addMeetingNote",
        result: { type: "unknown" },
      })
    ).toEqual({ meetingId: null });
  });

  it("ignores failures and other tools", () => {
    expect(
      meetingNotesChangeFromToolResult({
        name: "addMeetingNote",
        result: { type: "unknown", ok: false, error: "full" },
      })
    ).toBeNull();
    expect(
      meetingNotesChangeFromToolResult({
        name: "searchMeetings",
        result: { type: "meetings" },
      })
    ).toBeNull();
  });
});
