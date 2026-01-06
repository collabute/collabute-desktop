import { BrowserWindow } from "electron";
import type {
  RecordingState,
  TranscriptSegment,
  Meeting,
} from "../../shared/types";
import { IPC_CHANNELS } from "../../shared/types";
import { AudioBridge } from "./audio/audio-bridge";
import type { AudioChunkWithData, CaptureConfig } from "./audio/types";
import { DEFAULT_CAPTURE_CONFIG } from "./audio/types";
import { AudioStreamClient } from "./websocket/audio-stream-client";
import { MeetingApiClient, MeetingApiError } from "./api/meeting-api-client";

export type ChunkHandler = (chunk: AudioChunkWithData) => void;

export interface RecordingOptions {
  title?: string;
  captureConfig?: Partial<CaptureConfig>;
  serverUrl?: string;
  token?: string;
  enableStreaming?: boolean;
}

export class RecordingService {
  private state: RecordingState = {
    status: "idle",
    meetingId: null,
    meetingName: null,
    startTime: null,
    elapsedSeconds: 0,
    isPaused: false,
    audioLevel: 0,
  };

  private timerInterval: NodeJS.Timeout | null = null;
  private audioBridge: AudioBridge | null = null;
  private streamClient: AudioStreamClient | null = null;
  private apiClient: MeetingApiClient | null = null;
  private currentMeeting: Meeting | null = null;
  private chunkHandlers: Set<ChunkHandler> = new Set();

  getState(): RecordingState {
    return { ...this.state };
  }

  getCurrentMeeting(): Meeting | null {
    return this.currentMeeting;
  }

  onChunk(handler: ChunkHandler): () => void {
    this.chunkHandlers.add(handler);
    return () => this.chunkHandlers.delete(handler);
  }

  /**
   * Start a new meeting recording
   * Flow:
   * 1. Create meeting via REST API
   * 2. Start meeting via REST API
   * 3. Connect WebSocket
   * 4. Start audio capture
   */
  async start(
    options: RecordingOptions = {},
  ): Promise<{ success: boolean; meetingId?: string; error?: string }> {
    if (this.state.status === "recording") {
      return { success: false, error: "Already recording" };
    }

    const {
      title = `Meeting ${new Date().toLocaleString()}`,
      captureConfig,
      serverUrl,
      token,
      enableStreaming = true,
    } = options;

    if (enableStreaming && (!serverUrl || !token)) {
      return {
        success: false,
        error: "Server URL and token required for streaming",
      };
    }

    this.updateState({
      status: "starting",
      meetingId: null,
      meetingName: title,
    });

    try {
      let meetingId: string | undefined;

      if (enableStreaming && serverUrl && token) {
        // Step 1: Create meeting via REST API
        this.apiClient = new MeetingApiClient({ baseUrl: serverUrl, token });

        console.log("[RecordingService] Creating meeting...");
        const meeting = await this.apiClient.createMeeting({
          title,
          source: "MANUAL",
        });

        console.log(
          "[RecordingService] Meeting created:",
          JSON.stringify(meeting, null, 2),
        );
        console.log("[RecordingService] Meeting ID:", meeting.id);

        if (!meeting.id) {
          throw new Error("Meeting created but no ID returned from API");
        }

        meetingId = meeting.id;
        this.currentMeeting = meeting;

        this.updateState({
          meetingId: meeting.id,
          meetingName: meeting.title,
        });

        // Step 2: Start meeting via REST API
        console.log("[RecordingService] Starting meeting:", meeting.id);
        await this.apiClient.startMeeting(meeting.id);

        // Step 3: Connect WebSocket and join meeting room
        this.streamClient = new AudioStreamClient();

        this.streamClient.on("transcription", (segment) => {
          this.broadcastTranscription(segment);
        });

        this.streamClient.on("error", (error) => {
          console.error("[RecordingService] Stream error:", error.message);
        });

        this.streamClient.on("disconnected", (reason) => {
          console.warn("[RecordingService] Stream disconnected:", reason);
        });

        this.streamClient.on("reconnected", () => {
          console.log("[RecordingService] Stream reconnected");
        });

        await this.streamClient.connect({
          serverUrl,
          token,
          meetingId: meeting.id,
        });
      }

      // Step 4: Start audio capture
      this.audioBridge = new AudioBridge();

      this.audioBridge.on("chunk", (chunkWithData) => {
        this.handleAudioChunk(chunkWithData);
      });

      this.audioBridge.on("error", (error) => {
        console.error("[RecordingService] Audio error:", error.message);
        this.handleAudioError();
      });

      this.audioBridge.on("log", (log) => {
        if (log.level === "error") {
          console.error("[CollabuteAudio]", log.message);
        }
      });

      this.audioBridge.on("status", (status) => {
        console.log(
          "[RecordingService] Audio capture status:",
          status.status,
          status.isCapturing,
        );
        if (status.error) {
          console.warn(
            "[RecordingService] Audio capture errors:",
            status.error,
          );
        }
      });

      const finalCaptureConfig: CaptureConfig = {
        ...DEFAULT_CAPTURE_CONFIG,
        ...captureConfig,
      };

      await this.audioBridge.start(finalCaptureConfig);

      this.updateState({
        status: "recording",
        startTime: Date.now(),
        elapsedSeconds: 0,
        isPaused: false,
      });

      this.startTimer();

      return { success: true, meetingId };
    } catch (error) {
      const message = this.getErrorMessage(error);
      console.error("[RecordingService] Failed to start:", message);

      this.updateState({
        status: "idle",
        meetingId: null,
        meetingName: null,
      });

      this.cleanup();

      return { success: false, error: message };
    }
  }

  /**
   * Stop the current meeting recording
   * Flow:
   * 1. Stop audio capture
   * 2. Leave WebSocket room
   * 3. End meeting via REST API (triggers backend processing)
   */
  async stop(): Promise<{ success: boolean; error?: string }> {
    if (this.state.status !== "recording" && this.state.status !== "paused") {
      return { success: false, error: "Not recording" };
    }

    const meetingId = this.state.meetingId;
    this.stopTimer();
    this.updateState({ status: "stopping" });

    try {
      // Step 1: Stop audio capture
      if (this.audioBridge) {
        await this.audioBridge.stop();
      }
    } catch (error) {
      console.error("[RecordingService] Error stopping audio:", error);
    }

    try {
      // Step 2: Leave WebSocket room
      if (this.streamClient) {
        await this.streamClient.disconnect();
      }
    } catch (error) {
      console.error("[RecordingService] Error disconnecting stream:", error);
    }

    try {
      // Step 3: End meeting via REST API (triggers backend processing)
      if (this.apiClient && meetingId) {
        await this.apiClient.endMeeting(meetingId);
      }
    } catch (error) {
      console.error("[RecordingService] Error ending meeting:", error);
      // Don't fail the stop operation if API call fails
    }

    this.cleanup();

    this.updateState({
      status: "idle",
      meetingId: null,
      meetingName: null,
      startTime: null,
      elapsedSeconds: 0,
      isPaused: false,
      audioLevel: 0,
    });

    return { success: true };
  }

  async pause(): Promise<{ success: boolean }> {
    if (this.state.status !== "recording") {
      return { success: false };
    }

    this.stopTimer();
    this.updateState({ status: "paused", isPaused: true });

    return { success: true };
  }

  async resume(): Promise<{ success: boolean }> {
    if (this.state.status !== "paused") {
      return { success: false };
    }

    this.updateState({ status: "recording", isPaused: false });
    this.startTimer();

    return { success: true };
  }

  async listAudioDevices() {
    const bridge = new AudioBridge();
    try {
      const devices = await bridge.listDevices();
      bridge.destroy();
      return devices;
    } catch (error) {
      bridge.destroy();
      throw error;
    }
  }

  isStreaming(): boolean {
    return this.streamClient?.getIsConnected() ?? false;
  }

  private handleAudioChunk(chunkWithData: AudioChunkWithData): void {
    const rmsLevel = this.calculateRmsLevel(chunkWithData.data);
    this.updateState({ audioLevel: rmsLevel });
    this.broadcastAudioLevel(rmsLevel);

    const sequenceNum = this.streamClient?.getSequenceNumber() ?? 0;

    // Log every 10th chunk to avoid spam
    if (sequenceNum % 10 === 0) {
      console.log("[RecordingService] Audio chunk:", {
        source: chunkWithData.chunk.source,
        samples: chunkWithData.chunk.samples,
        rmsLevel: rmsLevel.toFixed(4),
        dataLength: chunkWithData.data.length,
        isStreaming: this.streamClient?.getIsConnected() ?? false,
      });
    }

    // Stream to backend via WebSocket
    if (this.streamClient?.getIsConnected()) {
      this.streamClient.sendChunk(chunkWithData);
    } else {
      console.warn("[RecordingService] Stream not connected, dropping chunk");
    }

    // Notify registered handlers
    this.chunkHandlers.forEach((handler) => {
      try {
        handler(chunkWithData);
      } catch (error) {
        console.error("[RecordingService] Chunk handler error:", error);
      }
    });

    this.broadcastAudioChunk(chunkWithData);
  }

  private broadcastAudioLevel(level: number): void {
    const windows = BrowserWindow.getAllWindows();
    windows.forEach((win) => {
      win.webContents.send(IPC_CHANNELS.AUDIO_LEVEL, level);
    });
  }

  private calculateRmsLevel(buffer: Buffer): number {
    const floatArray = new Float32Array(
      buffer.buffer,
      buffer.byteOffset,
      buffer.length / 4,
    );
    let sum = 0;
    for (let i = 0; i < floatArray.length; i++) {
      sum += floatArray[i] * floatArray[i];
    }
    const rms = Math.sqrt(sum / floatArray.length);
    return Math.min(1, rms * 3);
  }

  private handleAudioError(): void {
    if (this.state.status === "recording" || this.state.status === "starting") {
      this.stop();
    }
  }

  private startTimer(): void {
    this.timerInterval = setInterval(() => {
      this.updateState({
        elapsedSeconds: this.state.elapsedSeconds + 1,
      });
    }, 1000);
  }

  private stopTimer(): void {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }

  private updateState(partial: Partial<RecordingState>): void {
    this.state = { ...this.state, ...partial };
    this.broadcastState();
  }

  private broadcastState(): void {
    const windows = BrowserWindow.getAllWindows();
    windows.forEach((win) => {
      win.webContents.send(IPC_CHANNELS.RECORDING_STATE_CHANGED, this.state);
    });
  }

  private broadcastAudioChunk(chunkWithData: AudioChunkWithData): void {
    const windows = BrowserWindow.getAllWindows();
    const metadata = {
      source: chunkWithData.chunk.source,
      timestamp: chunkWithData.chunk.timestamp,
      duration: chunkWithData.chunk.duration,
      sampleRate: chunkWithData.chunk.sampleRate,
      samples: chunkWithData.chunk.samples,
    };
    windows.forEach((win) => {
      win.webContents.send(IPC_CHANNELS.AUDIO_CHUNK, metadata);
    });
  }

  private broadcastTranscription(segment: TranscriptSegment): void {
    console.log("[RecordingService] Broadcasting transcription:", {
      id: segment.id,
      text: segment.text.substring(0, 50),
      speaker: segment.speaker,
      isFinal: segment.isFinal,
    });
    const windows = BrowserWindow.getAllWindows();
    console.log(
      "[RecordingService] Broadcasting to",
      windows.length,
      "windows",
    );
    windows.forEach((win) => {
      win.webContents.send(IPC_CHANNELS.TRANSCRIPTION_UPDATE, segment);
    });
  }

  private getErrorMessage(error: unknown): string {
    if (error instanceof MeetingApiError) {
      if (error.isUnauthorized()) {
        return "Authentication failed. Please log in again.";
      }
      if (error.isRateLimited()) {
        return `Rate limited. Please try again in ${error.retryAfter ?? 60} seconds.`;
      }
      return error.message;
    }
    if (error instanceof Error) {
      return error.message;
    }
    return "Unknown error";
  }

  private cleanup(): void {
    if (this.audioBridge) {
      this.audioBridge.destroy();
      this.audioBridge = null;
    }
    if (this.streamClient) {
      this.streamClient.destroy();
      this.streamClient = null;
    }
    this.apiClient = null;
    this.currentMeeting = null;
  }

  destroy(): void {
    this.stopTimer();
    this.cleanup();
    this.chunkHandlers.clear();
  }
}
