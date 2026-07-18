import type {
  DesktopCaptureMode,
  DesktopCaptureOrchestrationState,
  DesktopCaptureOrigin,
  RecordingStartResponse,
} from "../../shared/types";
import type { CaptureEligibility } from "./auth";

export interface DesktopCaptureAuth {
  getCaptureEligibility(options: {
    requiresTrustedCaptureOwnership: boolean;
  }): CaptureEligibility;
}

export interface DesktopCaptureTransportRequest {
  mode: "LOCAL_SYSTEM_AUDIO";
  origin: DesktopCaptureOrigin;
  /** Reserved for the future server reservation contract; never dropped. */
  idempotencyKey?: string;
}

export interface DesktopBotTransportRequest {
  mode: "BOT";
  origin: DesktopCaptureOrigin;
  idempotencyKey?: string;
}

export interface DesktopCaptureStartRequest {
  origin: DesktopCaptureOrigin;
  requestedMode?: DesktopCaptureMode;
  idempotencyKey?: string;
  startLocal: (
    request: DesktopCaptureTransportRequest
  ) => Promise<RecordingStartResponse>;
  startBot?: (
    request: DesktopBotTransportRequest
  ) => Promise<RecordingStartResponse>;
}

export interface ActiveDesktopCapture {
  meetingId: string | null;
  meetingName: string | null;
}

/**
 * Owns the desktop transport choice. BOT deliberately has no local fallback:
 * it is reserved through the trusted gateway or fails closed.
 */
export class DesktopCaptureOrchestrator {
  constructor(private readonly auth: DesktopCaptureAuth) {}

  getState(input: {
    origin: DesktopCaptureOrigin;
    requestedMode?: DesktopCaptureMode;
  }): DesktopCaptureOrchestrationState {
    const requestedMode = input.requestedMode ?? "LOCAL_SYSTEM_AUDIO";
    return {
      origin: input.origin,
      requestedMode,
      selectedTransport:
        requestedMode === "LOCAL_SYSTEM_AUDIO" ? "LOCAL_SYSTEM_AUDIO" : null,
      botReservationReadiness:
        requestedMode === "LOCAL_SYSTEM_AUDIO"
          ? "NOT_REQUESTED"
          : "UNAVAILABLE",
    };
  }

  alreadyRecording(input: {
    origin: DesktopCaptureOrigin;
    requestedMode?: DesktopCaptureMode;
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
    const requestedMode = request.requestedMode ?? "LOCAL_SYSTEM_AUDIO";
    if (requestedMode !== "LOCAL_SYSTEM_AUDIO" && requestedMode !== "BOT") {
      return {
        success: false,
        error: "Unsupported capture mode.",
        code: "INVALID_CAPTURE_MODE",
      };
    }
    const state = this.getState({
      origin: request.origin,
      requestedMode,
    });

    if (requestedMode === "BOT") {
      const eligibility = this.auth.getCaptureEligibility({
        requiresTrustedCaptureOwnership: true,
      });
      if (!eligibility.eligible) {
        return {
          success: false,
          error: eligibility.message,
          code: eligibility.code,
          captureOrchestration: {
            ...state,
            botReservationReadiness: "REAUTHENTICATION_REQUIRED",
          },
        };
      }
      if (!request.startBot) {
        return {
          success: false,
          error: "Meeting bot capture is not available in this version of Collabute.",
          code: "BOT_RESERVATION_UNAVAILABLE",
          captureOrchestration: state,
        };
      }
      const result = await request.startBot({
        mode: "BOT",
        origin: request.origin,
        idempotencyKey: request.idempotencyKey,
      });
      return {
        ...result,
        captureOrchestration: {
          ...state,
          selectedTransport: result.success ? "BOT" : null,
          botReservationReadiness: result.success ? "RESERVED" : "UNAVAILABLE",
        },
      };
    }

    const result = await request.startLocal({
      mode: "LOCAL_SYSTEM_AUDIO",
      origin: request.origin,
      idempotencyKey: request.idempotencyKey,
    });
    return { ...result, captureOrchestration: state };
  }
}
