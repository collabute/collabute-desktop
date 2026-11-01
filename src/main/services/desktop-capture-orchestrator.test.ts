import { describe, expect, it, mock } from "bun:test";
import { DesktopCaptureOrchestrator } from "./desktop-capture-orchestrator";

describe("DesktopCaptureOrchestrator", () => {
  it("starts local capture for every entry point and preserves idempotency", async () => {
    const startLocal = mock(async () => ({
      success: true,
      meetingId: "meeting_1",
    }));
    const orchestrator = new DesktopCaptureOrchestrator();

    const result = await orchestrator.start({
      origin: "AUTO",
      idempotencyKey: "desktop:auto:event_1",
      startLocal,
    });

    expect(startLocal).toHaveBeenCalledWith({
      mode: "LOCAL_SYSTEM_AUDIO",
      origin: "AUTO",
      idempotencyKey: "desktop:auto:event_1",
    });
    expect(result).toEqual({
      success: true,
      meetingId: "meeting_1",
      captureOrchestration: {
        origin: "AUTO",
        selectedTransport: "LOCAL_SYSTEM_AUDIO",
      },
    });
  });

  it("passes local start failures through unchanged", async () => {
    const orchestrator = new DesktopCaptureOrchestrator();

    const result = await orchestrator.start({
      origin: "MANUAL",
      startLocal: mock(async () => ({
        success: false,
        error: "Please sign in to start recording meetings.",
        code: "AUTH_REQUIRED",
      })),
    });

    expect(result).toMatchObject({
      success: false,
      code: "AUTH_REQUIRED",
      captureOrchestration: { origin: "MANUAL" },
    });
  });

  it("returns the active meeting while another recording is in progress", () => {
    const orchestrator = new DesktopCaptureOrchestrator();

    expect(
      orchestrator.alreadyRecording({
        origin: "PROMPT",
        active: { meetingId: "meeting_active", meetingName: "Current meeting" },
      })
    ).toEqual({
      success: false,
      error: "A meeting is already being recorded.",
      code: "ALREADY_RECORDING",
      activeMeetingId: "meeting_active",
      activeMeetingName: "Current meeting",
      captureOrchestration: {
        origin: "PROMPT",
        selectedTransport: "LOCAL_SYSTEM_AUDIO",
      },
    });
  });
});
