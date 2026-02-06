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
import { timerRegistry } from "../utils/timer-registry";
import { ipcBroadcaster } from "../utils/ipc-broadcaster";
import { Worker } from "worker_threads";
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- used for worker path in startAudioWorker()
import * as path from "node:path";

export type ChunkHandler = (chunk: AudioChunkWithData) => void;

export interface RecordingOptions {
  title?: string;
  captureConfig?: Partial<CaptureConfig>;
  serverUrl?: string;
  wsUrl?: string;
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
  private audioWorker: Worker | null = null;
  private useWorkerThreads: boolean = true; // Feature flag for worker threads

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
    options: RecordingOptions = {}
  ): Promise<{ success: boolean; meetingId?: string; error?: string }> {
    if (this.state.status === "recording") {
      return { success: false, error: "Already recording" };
    }

    // Initialize audio processing worker if enabled
    if (this.useWorkerThreads) {
      try {
        await this.initializeAudioWorker();
      } catch (error) {
        console.warn(
          "[RecordingService] Failed to initialize audio worker, falling back to sync processing:",
          error
        );
        this.useWorkerThreads = false;
      }
    }

    const {
      title = `Meeting ${new Date().toLocaleString()}`,
      captureConfig,
      serverUrl,
      wsUrl,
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
          JSON.stringify(meeting, null, 2)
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

        this.streamClient.on("meetingStarted", (data) => {
          // Sync local timer with backend startedAt timestamp
          const serverStart = new Date(data.startedAt).getTime();
          const elapsed = Math.floor((Date.now() - serverStart) / 1000);
          if (elapsed >= 0) {
            console.log(
              `[RecordingService] Syncing timer from backend: ${elapsed}s`
            );
            this.updateState({ elapsedSeconds: elapsed });
          }
        });

        await this.streamClient.connect({
          serverUrl,
          wsBaseUrl: wsUrl,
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
          status.isCapturing
        );
        if (status.error) {
          console.warn(
            "[RecordingService] Audio capture errors:",
            status.error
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
    // Process audio level calculation asynchronously if worker is available
    let rmsLevel: number | undefined;
    if (this.audioWorker && this.useWorkerThreads) {
      this.calculateRmsLevelAsync(chunkWithData.data);
      // For logging, calculate synchronously when using worker
      rmsLevel = this.calculateRmsLevel(chunkWithData.data);
    } else {
      // Fallback to synchronous processing
      rmsLevel = this.calculateRmsLevel(chunkWithData.data);
      this.updateAudioLevel(rmsLevel);
    }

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
    // Debounce audio level broadcasts (100ms) - frequent updates
    ipcBroadcaster.broadcastDebounced(IPC_CHANNELS.AUDIO_LEVEL, 100, level);
  }

  /**
   * Initialize audio processing worker thread
   * Falls back to synchronous processing if worker is unavailable
   */
  private async initializeAudioWorker(): Promise<void> {
    if (this.audioWorker) return;

    // Disable worker threads for now - path resolution needs fixing
    // TODO: Fix worker path resolution for Electron build
    this.useWorkerThreads = false;
    return;

    /* Worker threads disabled - uncomment when path resolution is fixed
    // Worker threads may not be available in all Electron environments
    // Use synchronous processing as fallback
    let worker: Worker | null = null;
    try {
      // Worker path - handle both dev and production
      // Use app.getAppPath() for reliable path resolution in Electron
      const isDev = process.env.NODE_ENV === "development";
      const app = require("electron").app;
      const appPath = app.getAppPath();
      let workerPath: string;
      
      if (isDev) {
        // In dev, use source file from project root
        workerPath = path.join(appPath, "src", "main", "workers", "audio-processor.ts");
      } else {
        // In production, worker should be compiled and in resources
        workerPath = path.join(
          process.resourcesPath || appPath,
          "workers",
          "audio-processor.js"
        );
      }

      // Try to create worker, but don't fail if it doesn't work
      worker = new Worker(workerPath, {
        // Transfer buffer ownership for zero-copy (if supported)
        transferList: [],
      });
      
      // Attach error handlers immediately before any operations
      worker.on("error", (error: Error) => {
        console.error("[RecordingService] Audio worker thread error:", error);
        this.useWorkerThreads = false;
        this.cleanupAudioWorker();
      });

      worker.on("message", (result: { type: string; rmsLevel?: number; error?: string }) => {
        if (result.type === "result" && result.rmsLevel !== undefined) {
          this.updateAudioLevel(result.rmsLevel);
        } else if (result.type === "error") {
          console.error("[RecordingService] Audio worker error:", result.error);
          // Fallback to sync processing on error
          this.useWorkerThreads = false;
          this.cleanupAudioWorker();
        }
      });
      
      // Only assign to instance variable after successful setup
      this.audioWorker = worker;
      console.log("[RecordingService] Audio worker initialized successfully");
    } catch (error) {
      // Worker threads may not be available - use sync processing as fallback
      console.warn(
        "[RecordingService] Worker threads not available, using synchronous processing:",
        error instanceof Error ? error.message : String(error),
      );
      this.useWorkerThreads = false;
      // Clean up worker if it was partially created
      if (worker) {
        try {
          worker.terminate().catch(() => {
            // Ignore termination errors
          });
        } catch {
          // Ignore cleanup errors
        }
      }
      this.audioWorker = null;
    }
    */
  }

  /**
   * Calculate RMS level asynchronously using worker thread
   */
  private calculateRmsLevelAsync(buffer: Buffer): void {
    if (!this.audioWorker) {
      // Fallback to sync if worker not available
      const rmsLevel = this.calculateRmsLevel(buffer);
      this.updateAudioLevel(rmsLevel);
      return;
    }

    // Transfer buffer to worker (zero-copy if possible)
    try {
      const arrayBuffer = buffer.buffer;
      // Ensure we have an ArrayBuffer (not SharedArrayBuffer) for transfer
      let transferableBuffer: ArrayBuffer;
      if (arrayBuffer instanceof ArrayBuffer) {
        transferableBuffer = arrayBuffer;
      } else if (arrayBuffer instanceof SharedArrayBuffer) {
        // SharedArrayBuffer cannot be transferred, create a new ArrayBuffer copy
        transferableBuffer = new ArrayBuffer(arrayBuffer.byteLength);
        new Uint8Array(transferableBuffer).set(new Uint8Array(arrayBuffer));
      } else {
        // Fallback: create new ArrayBuffer from buffer
        const bufferCopy = buffer.slice();
        transferableBuffer = bufferCopy.buffer.slice(
          bufferCopy.byteOffset,
          bufferCopy.byteOffset + bufferCopy.byteLength
        );
      }

      this.audioWorker.postMessage(
        {
          type: "process",
          buffer: transferableBuffer,
          byteOffset: buffer.byteOffset,
          length: buffer.length,
        },
        [transferableBuffer] // Transfer ownership for zero-copy
      );
    } catch (error) {
      // If transfer fails, fallback to sync processing
      console.warn(
        "[RecordingService] Failed to transfer buffer to worker, using sync:",
        error
      );
      const rmsLevel = this.calculateRmsLevel(buffer);
      this.updateAudioLevel(rmsLevel);
    }
  }

  /**
   * Calculate RMS level synchronously (fallback)
   */
  private calculateRmsLevel(buffer: Buffer): number {
    const floatArray = new Float32Array(
      buffer.buffer,
      buffer.byteOffset,
      buffer.length / 4
    );
    let sum = 0;
    for (let i = 0; i < floatArray.length; i++) {
      sum += floatArray[i] * floatArray[i];
    }
    const rms = Math.sqrt(sum / floatArray.length);
    return Math.min(1, rms * 3);
  }

  /**
   * Cleanup audio worker thread
   */
  private cleanupAudioWorker(): void {
    if (this.audioWorker) {
      this.audioWorker.terminate().catch(console.error);
      this.audioWorker = null;
    }
  }

  private handleAudioError(): void {
    if (this.state.status === "recording" || this.state.status === "starting") {
      this.stop();
    }
  }

  private startTimer(): void {
    // Clear any existing timer before starting a new one
    if (this.timerInterval) {
      timerRegistry.clearInterval(this.timerInterval);
      this.timerInterval = null;
    }

    console.log("[RecordingService] Starting timer");
    this.timerInterval = timerRegistry.setInterval(() => {
      const newElapsed = this.state.elapsedSeconds + 1;
      this.updateState({
        elapsedSeconds: newElapsed,
      });
      // Log every 10 seconds to confirm timer is running
      if (newElapsed % 10 === 0) {
        console.log(`[RecordingService] Timer: ${newElapsed}s elapsed`);
      }
    }, 1000);
  }

  private stopTimer(): void {
    if (this.timerInterval) {
      console.log("[RecordingService] Stopping timer");
      timerRegistry.clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }

  private updateState(
    partial: Partial<RecordingState>,
    broadcast = true
  ): void {
    this.state = { ...this.state, ...partial };
    if (broadcast) {
      this.broadcastState();
    }
  }

  /** Update audio level without full state broadcast (uses dedicated channel) */
  private updateAudioLevel(level: number): void {
    this.state.audioLevel = level;
    this.broadcastAudioLevel(level);
  }

  private broadcastState(): void {
    // Broadcast state changes immediately (critical updates)
    ipcBroadcaster.broadcast(IPC_CHANNELS.RECORDING_STATE_CHANGED, this.state);
  }

  private broadcastAudioChunk(chunkWithData: AudioChunkWithData): void {
    // Batch audio chunk metadata broadcasts (non-critical UI updates)
    const metadata = {
      source: chunkWithData.chunk.source,
      timestamp: chunkWithData.chunk.timestamp,
      duration: chunkWithData.chunk.duration,
      sampleRate: chunkWithData.chunk.sampleRate,
      samples: chunkWithData.chunk.samples,
    };
    ipcBroadcaster.broadcastBatched(IPC_CHANNELS.AUDIO_CHUNK, metadata);
  }

  private broadcastTranscription(segment: TranscriptSegment): void {
    console.log("[RecordingService] Broadcasting transcription:", {
      id: segment.id,
      text: segment.text.substring(0, 50),
      speaker: segment.speaker,
      isFinal: segment.isFinal,
    });
    // Broadcast transcript updates immediately (critical real-time updates)
    ipcBroadcaster.broadcast(IPC_CHANNELS.TRANSCRIPTION_UPDATE, segment);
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
    this.cleanupAudioWorker();
    this.apiClient = null;
    this.currentMeeting = null;
  }

  destroy(): void {
    this.stopTimer();
    this.cleanup();
    this.chunkHandlers.clear();
    // Cleanup IPC broadcaster on service destroy
    ipcBroadcaster.cleanup();
  }
}
