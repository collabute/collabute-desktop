import "../../lib/prefer-hybrid-tls";
import { io, Socket } from "socket.io-client";
import { EventEmitter } from "node:events";
import type { AudioChunkWithData } from "../audio/types";
import type {
  TranscriptSegment,
  AudioChunkPayload,
  MeetingStartedEvent,
  MeetingModeDetectedPayload,
  MeetingModeChangedEvent,
  SpeakerNamesEvent,
  SpeakerObservationDetector,
  SpeakerObservationEvent,
  SpeakerObservationsPayload,
} from "../../../shared/types";
import { WS_CLIENT_CAPABILITIES, WS_EVENTS } from "../../../shared/types";
import { timerRegistry } from "../../utils/timer-registry";
import {
  createBearerExtraHeaders,
  createSocketIoAuthCallback,
  isAuthConnectError,
  type SocketConnectError,
  type SocketGetToken,
} from "./socket-auth";
import { briefForLog } from "../../lib/log-line";
import { cleanSpeakerObservation } from "./speaker-observation-names";

type AudioStreamEvents = {
  connected: [];
  disconnected: [reason: string];
  reconnecting: [attemptNumber: number];
  reconnected: [];
  error: [Error];
  transcription: [TranscriptSegment];
  meetingJoined: [{ meetingId: string }];
  meetingStarted: [MeetingStartedEvent];
  meetingModeChanged: [MeetingModeChangedEvent];
  speakerNames: [SpeakerNamesEvent];
};

type TokenProvider = SocketGetToken;

interface AudioStreamConfig {
  serverUrl: string;
  /** Base URL for WebSocket (meeting service). If not set, uses env or default. */
  wsBaseUrl?: string;
  token: string;
  getToken?: TokenProvider;
  meetingId: string;
  /** Sent in meeting:join so the server knows which client build it talks to. */
  appVersion?: string;
}

/**
 * Longest a stop spends handing over a drop's backlog: waiting for the link
 * to come back plus waiting for the server to take the queued chunks.
 */
const BACKLOG_ACK_WAIT_MS = 10_000;
/** Longest (within BACKLOG_ACK_WAIT_MS) a stop waits for a dropped link to return. */
const BACKLOG_RECONNECT_WAIT_MS = 8_000;
/** Most events meeting-service takes in one speaker:observations. */
const MAX_OBSERVATIONS_PER_BATCH = 200;

interface QueuedObservation {
  detector: SpeakerObservationDetector;
  event: SpeakerObservationEvent;
}

/**
 * Packs queued observations into speaker:observations payloads: one detector
 * per payload, events sorted by capture time, at most 200 each.
 */
export function buildSpeakerObservationBatches(
  meetingId: string,
  queued: QueuedObservation[]
): SpeakerObservationsPayload[] {
  const byDetector = new Map<string, QueuedObservation[]>();
  for (const item of queued) {
    const { app, method, version } = item.detector;
    const key = `${app}|${method}|${version}`;
    const group = byDetector.get(key);
    if (group) group.push(item);
    else byDetector.set(key, [item]);
  }

  const batches: SpeakerObservationsPayload[] = [];
  for (const group of byDetector.values()) {
    const events = group
      .map((item) => item.event)
      .sort((a, b) => a.observedAt - b.observedAt);
    for (
      let start = 0;
      start < events.length;
      start += MAX_OBSERVATIONS_PER_BATCH
    ) {
      batches.push({
        meetingId,
        detector: group[0].detector,
        events: events.slice(start, start + MAX_OBSERVATIONS_PER_BATCH),
      });
    }
  }
  return batches;
}

export class AudioStreamClient extends EventEmitter<AudioStreamEvents> {
  private socket: Socket | null = null;
  private config: AudioStreamConfig | null = null;
  private sequenceNumber = 0;
  private isConnected = false;
  private hasConnected = false;
  private authRejections = 0;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private isDestroyed = false;
  private isSendingPaused = false;
  /** Set while a stop hands over the backlog, so a reconnect doesn't flush it without acks. */
  private isHandingOverBacklog = false;
  private forcedAuthRefreshAttempted = false;
  private forceRefreshNextConnect = false;

  // Batching and backpressure handling
  private chunkQueue: Array<{ payload: AudioChunkPayload; timestamp: number }> =
    [];
  // Audio held while the link is down, dropped oldest-first past this. Chunks
  // are 500 ms per source and mic + system each send theirs, so 720 is about
  // 3 minutes of a call (~30 MB). It was 100, about 25 s.
  private maxQueueSize = 720;
  private droppedSinceLastLog = 0;
  private givenUp = false;
  private batchSize = 5; // Send chunks in batches of 5
  private batchTimer: NodeJS.Timeout | null = null;
  private batchInterval = 50; // Send batches every 50ms (20 batches/sec max)
  // Screen speaker observations go out about once a second. Like audio they
  // wait out a drop; past this many (several minutes' worth) the oldest go.
  private observationQueue: QueuedObservation[] = [];
  private maxObservationQueueSize = 2000;
  private observationTimer: NodeJS.Timeout | null = null;
  private observationInterval = 1000;

  async connect(config: AudioStreamConfig): Promise<void> {
    if (this.isDestroyed) {
      throw new Error("AudioStreamClient has been destroyed");
    }
    if (this.socket?.connected) {
      return;
    }

    const token = await this.resolveToken(config);

    // Config is set synchronously before async socket work begins.
    // This ensures sendChunk() can buffer payloads while connect() is in progress.
    this.config = { ...config, token };
    this.sequenceNumber = 0;
    this.isSendingPaused = false;
    this.hasConnected = false;
    this.authRejections = 0;

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error("Connection timeout"));
      }, 10000);

      // Connect to the gateway WebSocket endpoint with /ws namespace.
      const wsBaseUrl =
        config.wsBaseUrl ??
        process.env.COLLABUTE_WS_URL ??
        "http://localhost:8080";
      const wsUrl = `${wsBaseUrl}/ws`;

      console.log("[AudioStreamClient] Connecting to:", wsUrl);

      this.socket = io(wsUrl, {
        transports: ["websocket"],
        auth: createSocketIoAuthCallback(
          config.getToken,
          token,
          () => {
            const force = this.forceRefreshNextConnect;
            this.forceRefreshNextConnect = false;
            return force;
          },
          (freshToken) => {
            this.updateToken(freshToken);
          }
        ),
        extraHeaders: createBearerExtraHeaders(token),
        reconnection: true,
        reconnectionAttempts: this.maxReconnectAttempts,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 5000,
      });

      this.socket.on("connect", () => {
        clearTimeout(timeout);
        this.isConnected = true;
        this.reconnectAttempts = 0;
        this.authRejections = 0;
        if (!this.hasConnected) {
          this.hasConnected = true;
          this.socket?.io.reconnectionAttempts(Infinity);
        }
        this.forcedAuthRefreshAttempted = false;
        this.joinMeeting();
        this.emit("connected");
        // Flush any chunks buffered while connecting
        if (this.chunkQueue.length > 0) {
          this.flushBatch();
        }
        this.flushObservations();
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

      this.socket.on(
        "connect_error",
        (error: SocketConnectError) => {
          clearTimeout(timeout);
          this.reconnectAttempts++;

          console.error("[AudioStreamClient] Connection error:", {
            message: error.message,
            type: error.type,
            // Whole objects (a WebSocket error event, a request): log the gist.
            description: briefForLog(error.description),
            context: briefForLog(error.context),
            attempt: this.reconnectAttempts,
            maxAttempts: this.maxReconnectAttempts,
          });

          // Only rotate the refresh token when the server actually rejected
          // our credentials; transport errors just retry with a fresh-enough
          // access token.
          const authRejected = isAuthConnectError(error);
          this.authRejections = authRejected ? this.authRejections + 1 : 0;
          this.forceRefreshNextConnect = authRejected;
          void this.refreshSocketAuth("connect_error", {
            forceRefresh: authRejected && !this.forcedAuthRefreshAttempted,
          });

          if (
            this.authRejections >= this.maxReconnectAttempts ||
            (!this.hasConnected &&
              this.reconnectAttempts >= this.maxReconnectAttempts)
          ) {
            const errorMsg = `Connection failed after ${this.maxReconnectAttempts} attempts: ${error.message}`;
            console.error("[AudioStreamClient]", errorMsg);
            // Cleanup on max reconnect attempts reached
            this.cleanup();
            this.givenUp = true;
            this.emit("error", new Error(errorMsg));
            reject(error);
          }
        }
      );

      // Handle reconnection events
      this.socket.io.on("reconnect_attempt", (attemptNumber) => {
        void this.refreshSocketAuth("reconnect_attempt");
        this.emit("reconnecting", attemptNumber);
        console.log(
          "[AudioStreamClient] Reconnecting, attempt:",
          attemptNumber
        );
      });

      this.socket.io.on("reconnect", (attemptNumber) => {
        this.isConnected = true;
        this.emit("reconnected");
        console.log(
          "[AudioStreamClient] Reconnected after",
          attemptNumber,
          "attempts"
        );
        // Rejoin meeting room after reconnect
        this.joinMeeting();
      });

      this.setupEventHandlers();
    });
  }

  private async resolveToken(config: AudioStreamConfig): Promise<string> {
    const token =
      (await config.getToken?.({ reason: "connect" })) ?? config.token;
    if (!token) {
      throw new Error("No auth token available for audio stream");
    }
    return token;
  }

  private async refreshSocketAuth(
    reason: "connect" | "connect_error" | "reconnect_attempt",
    options: { forceRefresh?: boolean } = {}
  ): Promise<void> {
    if (!this.config?.getToken || !this.socket) return;

    try {
      if (options.forceRefresh) {
        this.forcedAuthRefreshAttempted = true;
      }

      const token = await this.config.getToken({
        reason,
        forceRefresh: options.forceRefresh,
      });
      if (!token) return;

      if (!options.forceRefresh && token === this.config.token) return;

      this.updateToken(token);
      this.reconnectAttempts = 0;
      console.log("[AudioStreamClient] Refreshed socket auth for", reason);
    } catch (error) {
      console.warn("[AudioStreamClient] Failed to refresh socket auth:", error);
    }
  }

  updateToken(token: string): void {
    if (!this.config || !token) return;

    this.config = { ...this.config, token };
    this.forcedAuthRefreshAttempted = false;
    if (!this.socket) return;

    this.socket.auth = { token };
    const managerOptions = this.socket.io.opts as typeof this.socket.io.opts & {
      extraHeaders?: Record<string, string>;
    };
    managerOptions.extraHeaders = {
      ...(managerOptions.extraHeaders ?? {}),
      Authorization: `Bearer ${token}`,
    };
  }

  private setupEventHandlers(): void {
    if (!this.socket) return;

    // Handle meeting joined confirmation
    this.socket.on(
      WS_EVENTS.SERVER.MEETING_JOINED,
      (data: { meetingId: string }) => {
        this.emit("meetingJoined", data);
        console.log("[AudioStreamClient] Joined meeting:", data.meetingId);
      }
    );

    // Handle realtime transcript - single unified event from backend
    this.socket.on(
      WS_EVENTS.SERVER.TRANSCRIPT_REALTIME,
      (segment: TranscriptSegment) => {
        // Interim words arrive several times a second; log settled lines only.
        if (segment.isFinal) {
          console.log("[AudioStreamClient] Received transcript:", {
            id: segment.id,
            text: segment.text.substring(0, 50),
            speaker: segment.speaker,
          });
        }
        this.emit("transcription", segment);
      }
    );

    // Meeting-room voices named live (full map each time)
    this.socket.on(
      WS_EVENTS.SERVER.TRANSCRIPT_SPEAKER_NAMES,
      (data: SpeakerNamesEvent) => {
        this.emit("speakerNames", data);
      }
    );

    // Handle meeting started - sync timer with backend startedAt
    this.socket.on(
      WS_EVENTS.SERVER.MEETING_STARTED,
      (data: MeetingStartedEvent) => {
        console.log("[AudioStreamClient] Meeting started:", data.meetingId);
        this.emit("meetingStarted", data);
      }
    );

    // Handle meeting mode transition (e.g. detector locked to MEETING_ROOM)
    this.socket.on(
      WS_EVENTS.SERVER.MEETING_MODE_CHANGED,
      (data: MeetingModeChangedEvent) => {
        console.log(
          "[AudioStreamClient] Meeting mode changed:",
          data.meetingId,
          data.mode
        );
        this.emit("meetingModeChanged", data);
      }
    );

    // Handle errors
    this.socket.on(WS_EVENTS.SERVER.ERROR, (error: { message: string }) => {
      this.emit("error", new Error(error.message));
    });
  }

  sendModeDetected(payload: MeetingModeDetectedPayload): void {
    if (!this.socket?.connected) {
      console.warn(
        "[AudioStreamClient] Socket not connected; dropping mode-detected event"
      );
      return;
    }
    console.log(
      "[AudioStreamClient] Sending mode-detected:",
      payload.meetingId,
      payload.mode,
      payload.confidence
    );
    this.socket.emit(WS_EVENTS.CLIENT.MEETING_MODE_DETECTED, payload);
  }

  private joinMeeting(): void {
    if (!this.socket || !this.config) return;

    this.socket.emit(WS_EVENTS.CLIENT.MEETING_JOIN, {
      meetingId: this.config.meetingId,
      capabilities: [WS_CLIENT_CAPABILITIES.TRANSCRIPT_INTERIM],
      appVersion: this.config.appVersion,
    });
  }

  sendChunk(chunkWithData: AudioChunkWithData): void {
    if (!this.config || this.isDestroyed || this.isSendingPaused) {
      return;
    }

    const sequenceNumber = this.sequenceNumber++;
    const { chunk, data } = chunkWithData;

    const payload: AudioChunkPayload = {
      meetingId: this.config.meetingId,
      sequenceNumber,
      source: chunk.source,
      timestamp: chunk.timestamp,
      duration: chunk.duration,
      sampleRate: chunk.sampleRate,
      channels: chunk.channels,
      samples: chunk.samples,
      data: data.toString("base64"),
    };

    // Queue for batching — chunks are buffered even before socket connects
    this.chunkQueue.push({ payload, timestamp: Date.now() });

    if (this.chunkQueue.length > this.maxQueueSize) {
      this.chunkQueue.shift();
      // Log once per 100 drops instead of every chunk.
      if (this.droppedSinceLastLog++ % 100 === 0) {
        console.warn(
          `[AudioStreamClient] Offline buffer full, dropping oldest audio (${this.droppedSinceLastLog} chunks so far)`
        );
      }
    }

    // Only start flush timer when connected
    if (this.socket?.connected && !this.batchTimer) {
      this.batchTimer = timerRegistry.setTimeout(() => {
        this.flushBatch();
      }, this.batchInterval);
    }
  }

  /** True once the client stopped trying to reach the server for good. */
  isGivenUp(): boolean {
    return this.givenUp;
  }

  /** Queues one screen observation; batches leave about once a second. */
  sendSpeakerObservation(
    detector: SpeakerObservationDetector,
    event: SpeakerObservationEvent
  ): void {
    if (!this.config || this.isDestroyed || this.isSendingPaused) {
      return;
    }

    this.observationQueue.push({
      detector,
      event: cleanSpeakerObservation(event),
    });
    if (this.observationQueue.length > this.maxObservationQueueSize) {
      this.observationQueue.shift();
    }

    if (!this.observationTimer) {
      this.observationTimer = timerRegistry.setTimeout(() => {
        this.observationTimer = null;
        this.flushObservations();
      }, this.observationInterval);
    }
  }

  private flushObservations(): void {
    if (
      this.isDestroyed ||
      !this.config ||
      !this.socket?.connected ||
      this.observationQueue.length === 0
    ) {
      return;
    }

    const batches = buildSpeakerObservationBatches(
      this.config.meetingId,
      this.observationQueue.splice(0)
    );
    for (const payload of batches) {
      this.socket.emit(WS_EVENTS.CLIENT.SPEAKER_OBSERVATIONS, payload);
    }
  }

  pauseSending(): void {
    this.isSendingPaused = true;
    this.chunkQueue = [];
    this.observationQueue = [];

    if (this.batchTimer) {
      timerRegistry.clearTimeout(this.batchTimer);
      this.batchTimer = null;
    }
  }

  resumeSending(): void {
    this.isSendingPaused = false;
  }

  /**
   * Flush batched chunks to server
   * Maintains exact same format - sends individual events, just batched in time
   */
  private flushBatch(): void {
    if (
      this.isDestroyed ||
      this.isHandingOverBacklog ||
      !this.socket?.connected ||
      this.chunkQueue.length === 0
    ) {
      this.batchTimer = null;
      return;
    }

    // Take up to batchSize chunks from queue
    const chunksToSend = this.chunkQueue.splice(0, this.batchSize);

    // Send each chunk as separate event (maintains server compatibility)
    // Batching is only temporal - reduces frequency, not format
    for (const { payload } of chunksToSend) {
      // Log every 20th chunk to avoid spam
      if (payload.sequenceNumber % 20 === 0) {
        console.log("[AudioStreamClient] Sending chunk:", {
          meetingId: payload.meetingId,
          source: payload.source,
          sequenceNumber: payload.sequenceNumber,
          duration: payload.duration,
          sampleRate: payload.sampleRate,
          samples: payload.samples,
        });
      }

      // Send with exact same event name and format
      this.socket.emit(WS_EVENTS.CLIENT.AUDIO_CHUNK, payload);
    }

    // Schedule next batch if queue still has items
    if (this.chunkQueue.length > 0) {
      this.batchTimer = timerRegistry.setTimeout(() => {
        this.flushBatch();
      }, this.batchInterval);
    } else {
      this.batchTimer = null;
    }
  }

  async disconnect(): Promise<void> {
    if (this.isDestroyed || !this.socket) return;

    // Audio still queued from a drop goes out before audio:end, so stopping
    // during or right after a drop doesn't throw the backlog away. A stop
    // mid-drop first gives the link a moment to come back. The server ends
    // the meeting on audio:end and refuses chunks after that, so wait for it
    // to acknowledge them (capped) before ending.
    if (this.chunkQueue.length > 0) {
      if (this.batchTimer) {
        timerRegistry.clearTimeout(this.batchTimer);
        this.batchTimer = null;
      }
      this.isHandingOverBacklog = true;
      const socket = this.socket;
      let capTimer: NodeJS.Timeout | undefined;
      const handoverCap = new Promise<void>((resolve) => {
        capTimer = setTimeout(resolve, BACKLOG_ACK_WAIT_MS);
      });
      if (!socket.connected && !this.givenUp) {
        await new Promise<void>((resolve) => {
          const done = () => {
            clearTimeout(timer);
            socket.off("connect", done);
            resolve();
          };
          const timer = setTimeout(done, BACKLOG_RECONNECT_WAIT_MS);
          socket.once("connect", done);
        });
      }
      if (!this.isDestroyed && this.socket === socket && socket.connected) {
        const queued = this.chunkQueue.splice(0);
        await Promise.race([
          Promise.allSettled(
            queued.map(({ payload }) =>
              socket.emitWithAck(WS_EVENTS.CLIENT.AUDIO_CHUNK, payload)
            )
          ),
          handoverCap,
        ]);
      }
      clearTimeout(capTimer);
      if (this.isDestroyed || this.socket !== socket) return;
    }

    if (this.config) {
      this.flushObservations();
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
    if (this.isDestroyed) return;

    // Clear batch timer
    if (this.batchTimer) {
      timerRegistry.clearTimeout(this.batchTimer);
      this.batchTimer = null;
    }
    if (this.observationTimer) {
      timerRegistry.clearTimeout(this.observationTimer);
      this.observationTimer = null;
    }

    // Flush remaining chunks before cleanup
    if (this.chunkQueue.length > 0 && this.socket?.connected) {
      this.flushBatch();
    }
    if (this.chunkQueue.length > 0) {
      console.warn(
        `[AudioStreamClient] Discarding ${this.chunkQueue.length} queued audio chunks the server never got`
      );
    }

    this.socket?.removeAllListeners();
    this.socket = null;
    this.config = null;
    this.isConnected = false;
    this.hasConnected = false;
    this.isSendingPaused = false;
    this.isHandingOverBacklog = false;
    this.sequenceNumber = 0;
    this.chunkQueue = [];
    this.observationQueue = [];
  }

  getIsConnected(): boolean {
    return this.isConnected && !this.isDestroyed;
  }

  getSequenceNumber(): number {
    return this.sequenceNumber;
  }

  destroy(): void {
    if (this.isDestroyed) return;
    this.isDestroyed = true;
    this.forceDisconnect();
    this.removeAllListeners();
  }
}
