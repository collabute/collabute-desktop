import type {
  DesktopCaptureOrchestrationState,
  DesktopCaptureOrigin,
  RecordingStartResponse,
} from "../../shared/types";

export interface DesktopCaptureTransportRequest {
  mode: "LOCAL_SYSTEM_AUDIO";
  origin: DesktopCaptureOrigin;
  idempotencyKey?: string;
}

export interface DesktopCaptureStartRequest {
  origin: DesktopCaptureOrigin;
  idempotencyKey?: string;
  startLocal: (
    request: DesktopCaptureTransportRequest
  ) => Promise<RecordingStartResponse>;
}

export interface ActiveDesktopCapture {
  meetingId: string | null;
  meetingName: string | null;
}

/**
 * Owns how a desktop capture starts. All capture happens on this Mac: every
 * entry point (manual, tray, meeting prompt, auto-start) records local audio.
 */
export class DesktopCaptureOrchestrator {
  getState(input: {
    origin: DesktopCaptureOrigin;
  }): DesktopCaptureOrchestrationState {
    return {
      origin: input.origin,
      selectedTransport: "LOCAL_SYSTEM_AUDIO",
    };
  }

  alreadyRecording(input: {
    origin: DesktopCaptureOrigin;
    active: ActiveDesktopCapture;
  }): RecordingStartResponse {
    return {
      success: false,
      error: "A meeting is already being recorded.",
      code: "ALREADY_RECORDING",
      activeMeetingId: input.active.meetingId ?? undefined,
      activeMeetingName: input.active.meetingName ?? undefined,
      captureOrchestration: this.getState(input),
    };
  }

  async start(
    request: DesktopCaptureStartRequest
  ): Promise<RecordingStartResponse> {
    const state = this.getState({ origin: request.origin });
    const result = await request.startLocal({
      mode: "LOCAL_SYSTEM_AUDIO",
      origin: request.origin,
      idempotencyKey: request.idempotencyKey,
    });
    return { ...result, captureOrchestration: state };
  }
}
