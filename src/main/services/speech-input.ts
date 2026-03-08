import type {
  RecordingControlResponse,
  SpeechInputStartResponse,
  SpeechInputState,
} from "../../shared/types";
import { IPC_CHANNELS } from "../../shared/types";
import type { AuthService } from "./auth";
import { AudioBridge } from "./audio/audio-bridge";
import type { AudioChunkWithData } from "./audio/types";
import type { PermissionsService } from "./permissions";
import type { RecordingService } from "./recording";
import type { StorageService } from "./storage";
import type { NetworkMonitor } from "./network-monitor";
import { SpeechInputClient } from "./websocket/speech-input-client";
import { ipcBroadcaster } from "../utils/ipc-broadcaster";
import { timerRegistry } from "../utils/timer-registry";

const SPEECH_CAPTURE_CONFIG = {
  sampleRate: 16000,
  chunkDurationMs: 250,
  captureSystemAudio: false,
  captureMicrophone: true,
} as const;

const SILENCE_THRESHOLD = 0.02;
const INITIAL_SILENCE_TIMEOUT_MS = 6000;
const TRAILING_SILENCE_TIMEOUT_MS = 2200;

function normalizeSpeechStartError(error: unknown): {
  message: string;
  code: string;
} {
  const rawMessage =
    error instanceof Error ? error.message : "Couldn't start speech input.";

  if (
    rawMessage.includes("did not acknowledge the session start") ||
    rawMessage.includes("connection timeout")
  ) {
    return {
      message:
        "Speech input isn't available in this environment yet. The desktop UI is wired, but the realtime backend endpoint is not responding.",
      code: "BACKEND_UNAVAILABLE",
    };
  }

  if (rawMessage.includes("socket is not connected")) {
    return {
      message:
        "Speech input couldn't connect to the realtime service. Check that the backend speech websocket is running.",
      code: "BACKEND_UNAVAILABLE",
    };
  }

  if (rawMessage.toLowerCase().includes("not authenticated")) {
    return {
      message:
        "Your session could not be verified for speech input. Sign in again if this keeps happening.",
      code: "AUTH_REQUIRED",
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
  private client: SpeechInputClient | null = null;
  private silenceTimer: NodeJS.Timeout | null = null;
  private errorResetTimer: NodeJS.Timeout | null = null;
  private pendingStopPromise: Promise<RecordingControlResponse> | null = null;
  private hasDetectedSpeech = false;

  constructor(
    private readonly permissionsService: PermissionsService,
    private readonly storageService: StorageService,
    private readonly authService: AuthService,
    private readonly recordingService: RecordingService,
    private readonly networkMonitor: NetworkMonitor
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

    const sessionIsValid = await this.authService.validateSession();
    const tokens = this.authService.getTokens();
    if (!sessionIsValid || !tokens?.accessToken) {
      return {
        success: false,
        error:
          "Your session needs to be refreshed before speech input can start. Sign in again if this keeps happening.",
        code: "AUTH_REQUIRED",
      };
    }

    this.clearErrorResetTimer();
    this.hasDetectedSpeech = false;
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
          "Microphone permission is required for speech input.",
          "PERMISSION_DENIED"
        );
      }

      this.client = new SpeechInputClient();
      this.setupClientHandlers(this.client);

      this.updateState({ status: "connecting", error: null });

      await this.client.connect({
        wsBaseUrl: this.storageService.getResolvedWsUrl(),
        token: tokens.accessToken,
      });

      const response = await this.client.startSession();
      if (!response.success || !response.sessionId) {
        return this.failStart(
          response.error || "Couldn't start speech input.",
          response.code || "START_FAILED"
        );
      }

      this.audioBridge = new AudioBridge();
      this.setupAudioBridgeHandlers(this.audioBridge);
      await this.audioBridge.start(SPEECH_CAPTURE_CONFIG);

      this.updateState({
        status: "listening",
        sessionId: response.sessionId,
        error: null,
        startedAt: Date.now(),
        audioLevel: 0,
      });
      this.scheduleSilenceStop(INITIAL_SILENCE_TIMEOUT_MS);

      return { success: true, sessionId: response.sessionId };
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
    const sessionId = this.state.sessionId;
    this.clearSilenceTimer();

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

    try {
      if (sessionId && this.client) {
        await this.client.stopSession(sessionId);
      }
    } catch (error) {
      console.warn("[SpeechInputService] Failed to stop remote session:", error);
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

  private setupAudioBridgeHandlers(audioBridge: AudioBridge): void {
    audioBridge.on("chunk", (chunkWithData) => {
      this.handleChunk(chunkWithData);
    });

    audioBridge.on("error", (error) => {
      console.error("[SpeechInputService] Audio bridge error:", error);
      this.handleRuntimeError(
        "Speech input stopped because microphone capture failed."
      );
    });
  }

  private setupClientHandlers(client: SpeechInputClient): void {
    client.on("transcript", (event) => {
      this.hasDetectedSpeech = true;
      this.scheduleSilenceStop(TRAILING_SILENCE_TIMEOUT_MS);
      ipcBroadcaster.broadcast(IPC_CHANNELS.SPEECH_INPUT_TRANSCRIPT, event);
    });

    client.on("error", (error) => {
      console.error("[SpeechInputService] Client error:", error);
      this.handleRuntimeError("Speech input connection was interrupted.");
    });

    client.on("disconnected", (reason) => {
      if (this.state.status !== "idle" && reason !== "io client disconnect") {
        this.handleRuntimeError("Speech input connection was interrupted.");
      }
    });
  }

  private handleChunk(chunkWithData: AudioChunkWithData): void {
    if (chunkWithData.chunk.source !== "microphone") {
      return;
    }

    const level = this.calculateRmsLevel(chunkWithData.data);
    this.updateState({ audioLevel: level }, true);

    if (level > SILENCE_THRESHOLD) {
      this.hasDetectedSpeech = true;
      this.scheduleSilenceStop(TRAILING_SILENCE_TIMEOUT_MS);
    }

    if (this.state.sessionId && this.client) {
      this.client.sendChunk(this.state.sessionId, chunkWithData);
    }
  }

  private calculateRmsLevel(buffer: Buffer): number {
    const floatArray = new Float32Array(
      buffer.buffer,
      buffer.byteOffset,
      buffer.length / 4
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

  private scheduleSilenceStop(timeoutMs: number): void {
    this.clearSilenceTimer();
    this.silenceTimer = timerRegistry.setTimeout(() => {
      void this.stop("AUTO_STOPPED");
    }, timeoutMs);
  }

  private clearSilenceTimer(): void {
    if (!this.silenceTimer) return;
    timerRegistry.clearTimeout(this.silenceTimer);
    this.silenceTimer = null;
  }

  private clearErrorResetTimer(): void {
    if (!this.errorResetTimer) return;
    timerRegistry.clearTimeout(this.errorResetTimer);
    this.errorResetTimer = null;
  }

  private async cleanupActiveResources(): Promise<void> {
    this.clearSilenceTimer();

    if (this.audioBridge) {
      this.audioBridge.destroy();
      this.audioBridge = null;
    }

    if (this.client) {
      await this.client.disconnect();
      this.client.destroy();
      this.client = null;
    }

    this.hasDetectedSpeech = false;
  }

  private failStart(
    error: string,
    code: string
  ): SpeechInputStartResponse {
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
    }, 2600);

    return { success: false, error, code };
  }

  private handleRuntimeError(message: string): void {
    if (this.state.status === "idle" || this.state.status === "error") {
      return;
    }

    this.clearSilenceTimer();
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
    }, 2600);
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
}
