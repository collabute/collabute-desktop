import type {
  RecordingControlResponse,
  SpeechInputStartResponse,
  SpeechInputState,
} from "../../shared/types";
import { IPC_CHANNELS } from "../../shared/types";
import { AudioBridge } from "./audio/audio-bridge";
import type { AudioChunkWithData } from "./audio/types";
import type { PermissionsService } from "./permissions";
import type { RecordingService } from "./recording";
import type { StorageService } from "./storage";
import type { NetworkMonitor } from "./network-monitor";
import type { AuthService } from "./auth";
import { SpeechInputClient } from "./websocket/speech-input-client";
import { ipcBroadcaster } from "../utils/ipc-broadcaster";
import { timerRegistry } from "../utils/timer-registry";

const SPEECH_CAPTURE_CONFIG = {
  sampleRate: 24000,
  chunkDurationMs: 200,
  captureSystemAudio: false,
  captureMicrophone: true,
} as const;

const SESSION_IDLE_TIMEOUT_MS = 20000;
const ERROR_RESET_MS = 2600;
const SPEECH_ACTIVITY_THRESHOLD = 0.02;

function normalizeSpeechStartError(error: unknown): {
  message: string;
  code: string;
} {
  const rawMessage =
    error instanceof Error ? error.message : "Couldn't start speech input.";
  const message = rawMessage.toLowerCase();

  if (message.includes("not authenticated")) {
    return {
      message: "Speech input requires an active signed-in session.",
      code: "NOT_AUTHENTICATED",
    };
  }

  if (message.includes("timeout")) {
    return {
      message: "Speech input couldn't reach the transcription service.",
      code: "SERVICE_UNAVAILABLE",
    };
  }

  if (message.includes("offline") || message.includes("network")) {
    return {
      message: "Speech input is unavailable while offline.",
      code: "OFFLINE",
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

  private audioBridge: AudioBridge | null = null;
  private speechClient: SpeechInputClient | null = null;
  private idleStopTimer: NodeJS.Timeout | null = null;
  private errorResetTimer: NodeJS.Timeout | null = null;
  private pendingStopPromise: Promise<RecordingControlResponse> | null = null;

  constructor(
    private readonly permissionsService: PermissionsService,
    private readonly storageService: StorageService,
    private readonly authService: AuthService,
    private readonly recordingService: RecordingService,
    private readonly networkMonitor: NetworkMonitor,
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

  getState(): SpeechInputState {
    return { ...this.state };
  }

  async start(): Promise<SpeechInputStartResponse> {
    if (this.state.status !== "idle") {
      return {
        success: false,
        error: "Speech input is already active.",
        code: "ALREADY_ACTIVE",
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
        error: "Speech input is unavailable while meeting recording is active.",
        code: "RECORDING_ACTIVE",
      };
    }

    if (!this.networkMonitor.isOnline()) {
      return {
        success: false,
        error: "Speech input is unavailable while offline.",
        code: "OFFLINE",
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
      const token = await this.getValidatedAccessToken();
      if (!token) {
        return this.failStart(
          "Speech input requires an active signed-in session.",
          "NOT_AUTHENTICATED",
        );
      }

      let microphonePermission =
        await this.permissionsService.checkPermission("microphone");
      if (microphonePermission !== "granted") {
        microphonePermission =
          await this.permissionsService.requestPermission("microphone");
      }

      if (microphonePermission !== "granted") {
        return this.failStart(
          "Microphone permission is required for speech input.",
          "PERMISSION_DENIED",
        );
      }

      this.updateState({ status: "connecting", error: null });

      this.speechClient = new SpeechInputClient();
      this.setupClientHandlers(this.speechClient);
      await this.speechClient.connect({
        wsBaseUrl: this.storageService.getResolvedWsUrl(),
        token,
      });

      const started = await this.speechClient.startSession();
      if (!started.success || !started.sessionId) {
        return this.failStart(
          started.error ?? "Speech input couldn't start.",
          started.code ?? "START_FAILED",
        );
      }

      this.audioBridge = new AudioBridge();
      this.setupAudioBridgeHandlers(this.audioBridge, started.sessionId);
      await this.audioBridge.start(SPEECH_CAPTURE_CONFIG);

      this.updateState({
        status: "listening",
        sessionId: started.sessionId,
        error: null,
        startedAt: Date.now(),
        audioLevel: 0,
      });
      this.scheduleIdleStop();

      return { success: true, sessionId: started.sessionId };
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
    this.clearIdleStopTimer();

    this.updateState({
      status: "finalizing",
      audioLevel: 0,
    });

    try {
      if (this.audioBridge) {
        await this.audioBridge.stop();
      }
    } catch (error) {
      console.warn("[SpeechInputService] Failed to stop audio bridge:", error);
    }

    const activeSessionId = this.state.sessionId;
    if (this.speechClient && activeSessionId) {
      try {
        await this.speechClient.stopSession(activeSessionId);
      } catch (error) {
        console.warn("[SpeechInputService] Failed to stop speech session:", error);
      }
    }

    await this.cleanupActiveResources();

    this.updateState({
      status: "idle",
      sessionId: null,
      error: null,
      audioLevel: 0,
      startedAt: null,
    });

    return { success: true, code };
  }

  private setupClientHandlers(client: SpeechInputClient): void {
    client.on("transcript", (event) => {
      ipcBroadcaster.broadcast(IPC_CHANNELS.SPEECH_INPUT_TRANSCRIPT, event);
    });

    client.on("stopped", () => {
      if (this.state.status !== "idle") {
        void this.stop("BACKEND_STOPPED");
      }
    });

    client.on("disconnected", (reason) => {
      if (this.state.status === "idle" || reason === "io client disconnect") {
        return;
      }
      this.handleRuntimeError("Speech input disconnected from the transcription service.");
    });

    client.on("error", (error) => {
      console.error("[SpeechInputService] Speech client error:", error);
      this.handleRuntimeError("Speech input couldn't reach the transcription service.");
    });
  }

  private setupAudioBridgeHandlers(
    audioBridge: AudioBridge,
    sessionId: string,
  ): void {
    audioBridge.on("chunk", (chunkWithData) => {
      this.handleChunk(sessionId, chunkWithData);
    });

    audioBridge.on("error", (error) => {
      console.error("[SpeechInputService] Audio bridge error:", error);
      this.handleRuntimeError(
        "Speech input stopped because microphone capture failed.",
      );
    });
  }

  private handleChunk(
    sessionId: string,
    chunkWithData: AudioChunkWithData,
  ): void {
    if (chunkWithData.chunk.source !== "microphone") {
      return;
    }

    const level = this.calculateRmsLevel(chunkWithData.data);
    this.updateState({ audioLevel: level }, false);

    if (level > SPEECH_ACTIVITY_THRESHOLD) {
      this.scheduleIdleStop();
    }

    this.speechClient?.sendChunk(sessionId, chunkWithData);
  }

  private calculateRmsLevel(buffer: Buffer): number {
    const floatArray = new Float32Array(
      buffer.buffer,
      buffer.byteOffset,
      buffer.length / 4,
    );
    if (floatArray.length === 0) {
      return 0;
    }

    let sum = 0;
    for (let i = 0; i < floatArray.length; i++) {
      sum += floatArray[i] * floatArray[i];
    }
    const rms = Math.sqrt(sum / floatArray.length);
    return Math.min(1, rms * 3);
  }

  private scheduleIdleStop(): void {
    this.clearIdleStopTimer();
    this.idleStopTimer = timerRegistry.setTimeout(() => {
      void this.stop("AUTO_STOPPED");
    }, SESSION_IDLE_TIMEOUT_MS);
  }

  private clearIdleStopTimer(): void {
    if (!this.idleStopTimer) {
      return;
    }

    timerRegistry.clearTimeout(this.idleStopTimer);
    this.idleStopTimer = null;
  }

  private clearErrorResetTimer(): void {
    if (!this.errorResetTimer) {
      return;
    }

    timerRegistry.clearTimeout(this.errorResetTimer);
    this.errorResetTimer = null;
  }

  private async cleanupActiveResources(): Promise<void> {
    this.clearIdleStopTimer();

    if (this.audioBridge) {
      this.audioBridge.destroy();
      this.audioBridge = null;
    }

    if (this.speechClient) {
      this.speechClient.destroy();
      this.speechClient = null;
    }
  }

  private failStart(error: string, code: string): SpeechInputStartResponse {
    void this.cleanupActiveResources();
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

    void this.cleanupActiveResources();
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
    broadcastImmediately = true,
  ): void {
    this.state = { ...this.state, ...partial };
    if (broadcastImmediately) {
      ipcBroadcaster.broadcast(IPC_CHANNELS.SPEECH_INPUT_STATE_CHANGED, this.state);
      return;
    }

    ipcBroadcaster.broadcastDebounced(
      IPC_CHANNELS.SPEECH_INPUT_STATE_CHANGED,
      50,
      this.state,
    );
  }

  private async getValidatedAccessToken(): Promise<string | null> {
    const validSession = await this.authService.validateSession();
    if (!validSession) {
      const refreshed = await this.authService.refreshSession();
      if (!refreshed) {
        return null;
      }
    }

    return this.authService.getTokens()?.accessToken ?? null;
  }
}
