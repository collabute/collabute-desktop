import { describe, expect, it } from "bun:test";
import type { MeetingDetectedPromptPayload } from "@shared/types";
import { applyMeetingPromptShow } from "./meeting-prompt-overlay-state";

const prompt: MeetingDetectedPromptPayload = {
  eventId: "detected:https://meet.google.com/iwj-ituh-hsm",
  title: "Meet – iwj-ituh-hsm",
  meetingUrl: "https://meet.google.com/iwj-ituh-hsm",
  sourceLabel: "Google Meet",
  sourceApp: "Helium",
  detectedAt: "2026-11-27T10:00:00.000Z",
};

describe("applyMeetingPromptShow", () => {
  it("keeps Take notes in progress on an in-place refresh", () => {
    const next = applyMeetingPromptShow(
      { prompt, isSubmitting: true, feedback: "x" },
      {
        ...prompt,
        title: "Meet – iwj-ituh-hsm - Camera and microphone recording",
        updatedInPlace: true,
      }
    );
    expect(next.isSubmitting).toBe(true);
    expect(next.feedback).toBe("x");
    expect(next.prompt?.title).toContain("Camera");
  });

  it("starts a fresh prompt clean", () => {
    const next = applyMeetingPromptShow(
      { prompt, isSubmitting: true, feedback: "x" },
      { ...prompt, eventId: "evt_2" }
    );
    expect(next).toEqual({
      prompt: { ...prompt, eventId: "evt_2" },
      isSubmitting: false,
      feedback: null,
    });
  });

  it("treats an in-place payload with nothing on screen as fresh", () => {
    const next = applyMeetingPromptShow(
      { prompt: null, isSubmitting: true, feedback: "x" },
      { ...prompt, updatedInPlace: true }
    );
    expect(next.isSubmitting).toBe(false);
    expect(next.feedback).toBeNull();
  });
});
