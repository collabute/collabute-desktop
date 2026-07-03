import { describe, expect, it } from "bun:test";
import { shouldRenderMeetingTaskSuggestions } from "./meeting-task-suggestions-state";

describe("shouldRenderMeetingTaskSuggestions", () => {
  it("hides suggestions while the meeting is still processing", () => {
    expect(shouldRenderMeetingTaskSuggestions("PROCESSING", 2)).toBe(false);
  });

  it("hides suggestions when there are no pending meeting suggestions", () => {
    expect(shouldRenderMeetingTaskSuggestions("COMPLETED", 0)).toBe(false);
  });

  it("shows suggestions for completed meetings with pending items", () => {
    expect(shouldRenderMeetingTaskSuggestions("COMPLETED", 3)).toBe(true);
  });

  it("shows suggestions for transcript-ready meetings with pending items", () => {
    expect(shouldRenderMeetingTaskSuggestions("TRANSCRIPT_READY", 3)).toBe(true);
  });
});
