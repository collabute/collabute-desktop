import { randomUUID } from "node:crypto";
import type {
  RecordingControlResponse,
  SpeechInputStartResponse,
  SpeechInputState,
  SpeechInputTranscriptEvent,
} from "../../shared/types";
import { IPC_CHANNELS } from "../../shared/types";
import type { PermissionsService } from "./permissions";
import type { RecordingService } from "./recording";
import { AppleSpeechBridge } from "./apple-speech-bridge";
import { ipcBroadcaster } from "../utils/ipc-broadcaster";
import { timerRegistry } from "../utils/timer-registry";

const ERROR_RESET_MS = 2600;

function normalizeSpeechStartError(error: unknown): {
  message: string;
  code: string;
} {
  const rawMessage =
    error instanceof Error ? error.message : "Couldn't start dictation.";
  const message = rawMessage.toLowerCase();

  if (message.includes("microphone permission")) {
    return {
      message: "Microphone permission is required for dictation.",
      code: "PERMISSION_DENIED",
    };
  }

  if (message.includes("speech recognition model not found") || message.includes("MODEL_NOT_FOUND")) {
    return {
      message: "Speech recognition model is missing. Please restart the app.",
      code: "MODEL_NOT_FOUND",
    };
  }

  if (message.includes("failed to initialize speech recognition") || message.includes("INIT_FAILED")) {
    return {
      message: "Could not start speech recognition. Please try again.",
      code: "INIT_FAILED",
    };
  }

  if (message.includes("microphone is not available") || message.includes("MICROPHONE_UNAVAILABLE")) {
    return {
      message: "No microphone detected. Please connect a microphone and try again.",
      code: "MICROPHONE_UNAVAILABLE",
    };
  }

  if (message.includes("speech recognition permission")) {
    return {
      message: "Speech recognition permission is required for dictation.",
      code: "SPEECH_PERMISSION_DENIED",
    };
  }

  if (message.includes("unsupported locale") || message.includes("language not supported")) {
    return {
      message: "Dictation is unavailable for the current language.",
      code: "UNSUPPORTED_LOCALE",
    };
  }

  if (message.includes("siri and dictation are disabled")) {
    return {
      message: "Dictation is unavailable on this Mac.",
      code: "DICTATION_DISABLED",
    };
  }

  return {
    message: rawMessage,
    code: "START_FAILED",
  };
}

export class SpeechInputService {
  private state: SpeechInputState = {
    status: "idle",
    sessionId: null,
    error: null,
    audioLevel: 0,
    startedAt: null,
  };

  private bridge: AppleSpeechBridge | null = null;
  private errorResetTimer: NodeJS.Timeout | null = null;
  private pendingStopPromise: Promise<RecordingControlResponse> | null = null;
  private transcriptSequence = 0;

  constructor(
    private readonly permissionsService: PermissionsService,
    private readonly recordingService: RecordingService
  ) {
    this.recordingService.onStateChanged((state) => {
      const recordingActive =
        state.status === "starting" ||
        state.status === "recording" ||
        state.status === "paused" ||
        state.status === "stopping";
      if (recordingActive && this.state.status !== "idle") {
        void this.stop("RECORDING_STARTED");
      }
    });
  }

  prewarm(): void {
    if (process.platform !== "darwin") {
      return;
    }

    void this.getOrCreateBridge()
      .warmup()
      .catch((error) => {
        console.warn("[SpeechInputService] Failed to prewarm dictation helper:", error);
        this.resetBridge();
      });
  }

  getState(): SpeechInputState {
    return { ...this.state };
  }

  async start(): Promise<SpeechInputStartResponse> {
    if (this.state.status !== "idle") {
      return {
        success: false,
        error: "Dictation is already active.",
        code: "ALREADY_ACTIVE",
      };
    }

    if (process.platform !== "darwin") {
      return {
        success: false,
        error: "Dictation is currently available on macOS only.",
        code: "UNSUPPORTED_PLATFORM",
      };
    }

    const recordingState = this.recordingService.getState();
    if (
      recordingState.status === "starting" ||
      recordingState.status === "recording" ||
      recordingState.status === "paused" ||
      recordingState.status === "stopping"
    ) {
      return {
        success: false,
        error: "Dictation is unavailable while meeting recording is active.",
        code: "RECORDING_ACTIVE",
      };
    }

    this.clearErrorResetTimer();
    this.updateState({
      status: "requesting-permission",
      error: null,
      audioLevel: 0,
      sessionId: null,
      startedAt: null,
    });

    try {
      let microphonePermission =
        await this.permissionsService.checkPermission("microphone");
      if (microphonePermission !== "granted") {
        microphonePermission =
          await this.permissionsService.requestPermission("microphone");
      }

      if (microphonePermission !== "granted") {
        return this.failStart(
          "Microphone permission is required for dictation.",
          "PERMISSION_DENIED"
        );
      }

      const sessionId = randomUUID();
      this.transcriptSequence = 0;
      this.updateState({
        status: "connecting",
        error: null,
        sessionId,
        startedAt: Date.now(),
        audioLevel: 0,
      });

      const bridge = this.getOrCreateBridge();
      await bridge.start();

      console.log("[SpeechInputService] Dictation started", { sessionId });

      this.updateState({
        status: "listening",
        sessionId,
        error: null,
        startedAt: this.state.startedAt,
        audioLevel: 0,
      });

      return { success: true, sessionId };
    } catch (error) {
      const normalized = normalizeSpeechStartError(error);
      return this.failStart(normalized.message, normalized.code);
    }
  }

  async stop(code = "STOPPED"): Promise<RecordingControlResponse> {
    if (this.pendingStopPromise) {
      return this.pendingStopPromise;
    }

    if (this.state.status === "idle") {
      return { success: true, code };
    }

    this.pendingStopPromise = this.stopInternal(code);
    const result = await this.pendingStopPromise;
    this.pendingStopPromise = null;
    return result;
  }

  private async stopInternal(code: string): Promise<RecordingControlResponse> {
    this.updateState({ status: "finalizing", audioLevel: 0 });

    try {
      await this.bridge?.stop();
    } catch (error) {
      console.warn("[SpeechInputService] Failed to stop dictation:", error);
    }

    this.updateState({
      status: "idle",
      sessionId: null,
      error: null,
      audioLevel: 0,
      startedAt: null,
    });

    return { success: true, code };
  }

  private getOrCreateBridge(): AppleSpeechBridge {
    if (this.bridge) {
      return this.bridge;
    }

    const bridge = new AppleSpeechBridge();
    this.setupBridgeHandlers(bridge);
    this.bridge = bridge;
    return bridge;
  }

  private setupBridgeHandlers(bridge: AppleSpeechBridge): void {
    bridge.on("transcript", (event) => {
      const sessionId = this.state.sessionId;
      if (!sessionId) {
        console.warn("[SpeechInputService] Dropping transcript without session", event);
        return;
      }

      console.log("[SpeechInputService] Transcript", {
        sessionId,
        isFinal: event.isFinal,
        text: event.text,
      });

      const payload: SpeechInputTranscriptEvent = {
        id: `${sessionId}:${event.isFinal ? "final" : "partial"}:${++this.transcriptSequence}`,
        sessionId,
        text: event.text,
        isFinal: event.isFinal,
        createdAt: Date.now(),
      };

      ipcBroadcaster.broadcast(IPC_CHANNELS.SPEECH_INPUT_TRANSCRIPT, payload);
    });

    bridge.on("level", (value) => {
      if (this.state.status === "idle" || this.state.status === "error") {
        return;
      }
      this.updateState({ audioLevel: value }, false);
    });

    bridge.on("status", (status) => {
      console.log("[SpeechInputService] Native status", status);
      if (status.status === "error") {
        const normalized = normalizeSpeechStartError(status.error || "Dictation failed.");
        this.handleRuntimeError(normalized.message);
      }
    });

    bridge.on("error", (error) => {
      console.error("[SpeechInputService] Dictation helper error:", error);
      this.handleRuntimeError(
        error.message || "Dictation encountered an unexpected error."
      );
    });
  }

  private failStart(error: string, code: string): SpeechInputStartResponse {
    this.resetBridge();
    this.updateState({
      status: "error",
      error,
      audioLevel: 0,
      sessionId: null,
      startedAt: null,
    });

    this.errorResetTimer = timerRegistry.setTimeout(() => {
      this.updateState({
        status: "idle",
        error: null,
        audioLevel: 0,
        sessionId: null,
        startedAt: null,
      });
      this.errorResetTimer = null;
    }, ERROR_RESET_MS);

    return { success: false, error, code };
  }

  private handleRuntimeError(message: string): void {
    if (this.state.status === "idle" || this.state.status === "error") {
      return;
    }

    this.resetBridge();
    this.updateState({
      status: "error",
      error: message,
      sessionId: null,
      audioLevel: 0,
      startedAt: null,
    });

    this.errorResetTimer = timerRegistry.setTimeout(() => {
      this.updateState({
        status: "idle",
        error: null,
        audioLevel: 0,
        sessionId: null,
        startedAt: null,
      });
      this.errorResetTimer = null;
    }, ERROR_RESET_MS);
  }

  private updateState(
    partial: Partial<SpeechInputState>,
    broadcastImmediately = true
  ): void {
    this.state = { ...this.state, ...partial };
    if (broadcastImmediately) {
      ipcBroadcaster.broadcast(IPC_CHANNELS.SPEECH_INPUT_STATE_CHANGED, this.state);
      return;
    }

    ipcBroadcaster.broadcastDebounced(
      IPC_CHANNELS.SPEECH_INPUT_STATE_CHANGED,
      50,
      this.state
    );
  }

  private clearErrorResetTimer(): void {
    if (!this.errorResetTimer) {
      return;
    }

    timerRegistry.clearTimeout(this.errorResetTimer);
    this.errorResetTimer = null;
  }

  private resetBridge(): void {
    this.bridge?.destroy();
    this.bridge = null;
  }

  destroy(): void {
    this.clearErrorResetTimer();
    if (this.state.status !== "idle") {
      void this.stop("APP_QUIT");
    }
    this.resetBridge();
  }
}
