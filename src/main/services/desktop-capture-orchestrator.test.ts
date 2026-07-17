import { describe, expect, it, mock } from "bun:test";
import { DesktopCaptureOrchestrator } from "./desktop-capture-orchestrator";

describe("DesktopCaptureOrchestrator", () => {
  it("defaults every entry point to local capture and preserves idempotency", async () => {
    const startLocal = mock(async () => ({
      success: true,
      meetingId: "meeting_1",
    }));
    const auth = {
      getCaptureEligibility: mock(() => ({ eligible: true }) as const),
    };
    const orchestrator = new DesktopCaptureOrchestrator(auth);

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
    expect(auth.getCaptureEligibility).not.toHaveBeenCalled();
    expect(result.captureOrchestration).toEqual({
      origin: "AUTO",
      requestedMode: "LOCAL_SYSTEM_AUDIO",
      selectedTransport: "LOCAL_SYSTEM_AUDIO",
      botReservationReadiness: "NOT_REQUESTED",
    });
  });

  it("never bridges a BOT request to local capture while reservation is unavailable", async () => {
    const startLocal = mock(async () => ({ success: true }));
    const orchestrator = new DesktopCaptureOrchestrator({
      getCaptureEligibility: mock(() => ({ eligible: true }) as const),
    });

    const result = await orchestrator.start({
      origin: "MANUAL",
      requestedMode: "BOT",
      startLocal,
    });

    expect(startLocal).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      success: false,
      code: "BOT_RESERVATION_UNAVAILABLE",
      captureOrchestration: {
        requestedMode: "BOT",
        selectedTransport: null,
        botReservationReadiness: "UNAVAILABLE",
      },
    });
  });

  it("reserves a BOT capture through the trusted transport without starting local audio", async () => {
    const startLocal = mock(async () => ({ success: true }));
    const startBot = mock(async () => ({ success: true, meetingId: "meeting_bot_1" }));
    const orchestrator = new DesktopCaptureOrchestrator({
      getCaptureEligibility: mock(() => ({ eligible: true }) as const),
    });

    const result = await orchestrator.start({
      origin: "PROMPT",
      requestedMode: "BOT",
      idempotencyKey: "desktop:bot:event_1",
      startLocal,
      startBot,
    });

    expect(startLocal).not.toHaveBeenCalled();
    expect(startBot).toHaveBeenCalledWith({
      mode: "BOT",
      origin: "PROMPT",
      idempotencyKey: "desktop:bot:event_1",
    });
    expect(result.captureOrchestration).toEqual({
      origin: "PROMPT",
      requestedMode: "BOT",
      selectedTransport: "BOT",
      botReservationReadiness: "RESERVED",
    });
  });

  it("returns an explicit reauthentication state before any BOT transport", async () => {
    const startLocal = mock(async () => ({ success: true }));
    const orchestrator = new DesktopCaptureOrchestrator({
      getCaptureEligibility: mock(() => ({
        eligible: false as const,
        code: "CAPTURE_REAUTH_REQUIRED" as const,
        message: "Sign in again to continue with meeting capture.",
        reason: "CURRENT_SESSION_REQUIRED",
      })),
    });

    const result = await orchestrator.start({
      origin: "PROMPT",
      requestedMode: "BOT",
      startLocal,
    });

    expect(startLocal).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      success: false,
      code: "CAPTURE_REAUTH_REQUIRED",
      captureOrchestration: {
        botReservationReadiness: "REAUTHENTICATION_REQUIRED",
      },
    });
  });

  it("returns typed requested transport state while another recording is active", () => {
    const orchestrator = new DesktopCaptureOrchestrator({
      getCaptureEligibility: mock(() => ({ eligible: true }) as const),
    });

    expect(
      orchestrator.alreadyRecording({
        origin: "PROMPT",
        requestedMode: "BOT",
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
        requestedMode: "BOT",
        selectedTransport: null,
        botReservationReadiness: "UNAVAILABLE",
      },
    });
  });
});
