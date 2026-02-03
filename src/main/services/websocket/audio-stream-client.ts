import { io, Socket } from "socket.io-client";
import { EventEmitter } from "node:events";
import type { AudioChunkWithData } from "../audio/types";
import type {
  TranscriptSegment,
  AudioChunkPayload,
} from "../../../shared/types";
import { WS_EVENTS } from "../../../shared/types";

type AudioStreamEvents = {
  connected: [];
  disconnected: [reason: string];
  reconnecting: [attemptNumber: number];
  reconnected: [];
  error: [Error];
  transcription: [TranscriptSegment];
  meetingJoined: [{ meetingId: string }];
};

interface AudioStreamConfig {
  serverUrl: string;
  token: string;
  meetingId: string;
}

export class AudioStreamClient extends EventEmitter<AudioStreamEvents> {
  private socket: Socket | null = null;
  private config: AudioStreamConfig | null = null;
  private sequenceNumber = 0;
  private isConnected = false;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;

  async connect(config: AudioStreamConfig): Promise<void> {
    if (this.socket?.connected) {
      return;
    }

    this.config = config;
    this.sequenceNumber = 0;

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error("Connection timeout"));
      }, 10000);

      // Connect to WebSocket server with /ws namespace
      // WebSocket connects directly to meeting service (Socket.IO doesn't proxy well)
      // Use COLLABUTE_WS_URL env var or default to meeting service on port 3001
      const wsBaseUrl = process.env.COLLABUTE_WS_URL ?? "http://localhost:3001";
      const wsUrl = `${wsBaseUrl}/ws`;

      console.log("[AudioStreamClient] Connecting to:", wsUrl);

      this.socket = io(wsUrl, {
        transports: ["websocket", "polling"],
        auth: { token: config.token },
        reconnection: true,
        reconnectionAttempts: this.maxReconnectAttempts,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 5000,
      });

      this.socket.on("connect", () => {
        clearTimeout(timeout);
        this.isConnected = true;
        this.reconnectAttempts = 0;
        this.joinMeeting();
        this.emit("connected");
        resolve();
      });

      this.socket.on("disconnect", (reason) => {
        this.isConnected = false;
        this.emit("disconnected", reason);
        console.log("[AudioStreamClient] Disconnected:", reason);

        // Handle server-initiated disconnect
        if (reason === "io server disconnect") {
          // Server disconnected, need to reconnect manually
          this.socket?.connect();
        }
      });

      this.socket.on("connect_error", (error: Error & { type?: string; description?: string; context?: unknown }) => {
        clearTimeout(timeout);
        this.reconnectAttempts++;

        console.error("[AudioStreamClient] Connection error:", {
          message: error.message,
          type: error.type,
          description: error.description,
          context: error.context,
          attempt: this.reconnectAttempts,
          maxAttempts: this.maxReconnectAttempts,
        });

        if (this.reconnectAttempts >= this.maxReconnectAttempts) {
          const errorMsg = `Connection failed after ${this.maxReconnectAttempts} attempts: ${error.message}`;
          console.error("[AudioStreamClient]", errorMsg);
          this.emit("error", new Error(errorMsg));
          reject(error);
        }
      });

      // Handle reconnection events
      this.socket.io.on("reconnect_attempt", (attemptNumber) => {
        this.emit("reconnecting", attemptNumber);
        console.log(
          "[AudioStreamClient] Reconnecting, attempt:",
          attemptNumber,
        );
      });

      this.socket.io.on("reconnect", (attemptNumber) => {
        this.isConnected = true;
        this.emit("reconnected");
        console.log(
          "[AudioStreamClient] Reconnected after",
          attemptNumber,
          "attempts",
        );
        // Rejoin meeting room after reconnect
        this.joinMeeting();
      });

      this.setupEventHandlers();
    });
  }

  private setupEventHandlers(): void {
    if (!this.socket) return;

    // Handle meeting joined confirmation
    this.socket.on(
      WS_EVENTS.SERVER.MEETING_JOINED,
      (data: { meetingId: string }) => {
        this.emit("meetingJoined", data);
        console.log("[AudioStreamClient] Joined meeting:", data.meetingId);
      },
    );

    // Handle realtime transcript - single unified event from backend
    this.socket.on(
      WS_EVENTS.SERVER.TRANSCRIPT_REALTIME,
      (segment: TranscriptSegment) => {
        console.log("[AudioStreamClient] Received transcript:", {
          id: segment.id,
          text: segment.text.substring(0, 50),
          speaker: segment.speaker,
          isFinal: segment.isFinal,
        });
        this.emit("transcription", segment);
      },
    );

    // Handle errors
    this.socket.on(WS_EVENTS.SERVER.ERROR, (error: { message: string }) => {
      this.emit("error", new Error(error.message));
    });
  }

  private joinMeeting(): void {
    if (!this.socket || !this.config) return;

    this.socket.emit(WS_EVENTS.CLIENT.MEETING_JOIN, {
      meetingId: this.config.meetingId,
    });
  }

  sendChunk(chunkWithData: AudioChunkWithData): void {
    if (!this.socket?.connected || !this.config) {
      console.warn("[AudioStreamClient] Not connected, dropping chunk");
      return;
    }

    const sequenceNumber = this.sequenceNumber++;
    const { chunk, data } = chunkWithData;

    // Payload aligned with backend AudioChunkSchema
    const payload: AudioChunkPayload = {
      meetingId: this.config.meetingId,
      sequenceNumber,
      source: chunk.source,
      timestamp: Date.now(),
      duration: chunk.duration,
      sampleRate: chunk.sampleRate,
      channels: chunk.channels,
      samples: chunk.samples,
      data: data.toString("base64"),
    };

    // Log every 20th chunk to avoid spam
    if (sequenceNumber % 20 === 0) {
      console.log("[AudioStreamClient] Sending chunk:", {
        meetingId: payload.meetingId,
        source: payload.source,
        sequenceNumber,
        duration: payload.duration,
        sampleRate: payload.sampleRate,
        samples: payload.samples,
        dataLength: data.length,
      });
    }

    this.socket.emit(WS_EVENTS.CLIENT.AUDIO_CHUNK, payload);
  }

  async disconnect(): Promise<void> {
    if (!this.socket) return;

    if (this.config) {
      // Signal end of audio stream
      this.socket.emit(WS_EVENTS.CLIENT.AUDIO_END, {
        meetingId: this.config.meetingId,
      });

      // Leave the meeting room
      this.socket.emit(WS_EVENTS.CLIENT.MEETING_LEAVE, {
        meetingId: this.config.meetingId,
      });
    }

    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        this.forceDisconnect();
        resolve();
      }, 2000);

      this.socket?.once("disconnect", () => {
        clearTimeout(timeout);
        this.cleanup();
        resolve();
      });

      this.socket?.disconnect();
    });
  }

  private forceDisconnect(): void {
    this.socket?.disconnect();
    this.cleanup();
  }

  private cleanup(): void {
    this.socket?.removeAllListeners();
    this.socket = null;
    this.config = null;
    this.isConnected = false;
    this.sequenceNumber = 0;
  }

  getIsConnected(): boolean {
    return this.isConnected;
  }

  getSequenceNumber(): number {
    return this.sequenceNumber;
  }

  destroy(): void {
    this.forceDisconnect();
    this.removeAllListeners();
  }
}
