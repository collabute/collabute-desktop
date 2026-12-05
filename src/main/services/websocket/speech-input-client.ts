import "../../lib/prefer-hybrid-tls";
import { EventEmitter } from "node:events";
import { io, type Socket } from "socket.io-client";
import type { AudioChunkWithData } from "../audio/types";
import {
  WS_EVENTS,
  type SpeechInputErrorEvent,
  type SpeechInputStartResponse,
  type SpeechInputTranscriptEvent,
} from "../../../shared/types";

type SpeechInputClientEvents = {
  connected: [];
  disconnected: [reason: string];
  transcript: [event: SpeechInputTranscriptEvent];
  stopped: [];
  error: [error: Error];
};

interface SpeechInputClientConfig {
  wsBaseUrl: string;
  token: string;
}

interface SpeechInputAudioChunkPayload {
  sessionId: string;
  timestamp: number;
  duration: number;
  sampleRate: number;
  channels: number;
  samples: number;
  data: string;
}

interface SpeechInputChunkResponse {
  success?: boolean;
  error?: string;
}

export class SpeechInputClient extends EventEmitter<SpeechInputClientEvents> {
  private socket: Socket | null = null;
  private config: SpeechInputClientConfig | null = null;
  private isDestroyed = false;
  private chunkSendFailures = 0;

  async connect(config: SpeechInputClientConfig): Promise<void> {
    if (this.isDestroyed) {
      throw new Error("SpeechInputClient has been destroyed");
    }
    if (this.socket?.connected) {
      return;
    }

    this.config = config;

    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error("Speech input connection timeout"));
      }, 10000);

      const wsUrl = `${config.wsBaseUrl}/ws`;
      this.socket = io(wsUrl, {
        transports: ["websocket"],
        auth: { token: config.token },
        extraHeaders: {
          Authorization: `Bearer ${config.token}`,
        },
        reconnection: false,
      });

      this.socket.on("connect", async () => {
        try {
          await this.authenticateSocket(config.token);
          clearTimeout(timeout);
          this.emit("connected");
          resolve();
        } catch (error) {
          clearTimeout(timeout);
          const authError =
            error instanceof Error
              ? error
              : new Error("Speech input authentication failed");
          this.emit("error", authError);
          this.socket?.disconnect();
          reject(authError);
        }
      });

      this.socket.on("disconnect", (reason) => {
        this.emit("disconnected", reason);
      });

      this.socket.on("connect_error", (error: Error) => {
        clearTimeout(timeout);
        this.emit("error", error);
        reject(error);
      });

      this.setupEventHandlers();
    });
  }

  async startSession(): Promise<SpeechInputStartResponse> {
    if (!this.socket?.connected) {
      throw new Error("Speech input socket is not connected");
    }

    return new Promise<SpeechInputStartResponse>((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(
          new Error(
            "Speech input backend did not acknowledge the session start."
          )
        );
      }, 10000);

      this.socket?.emit(
        WS_EVENTS.CLIENT.SPEECH_INPUT_START,
        {},
        (response?: SpeechInputStartResponse) => {
          clearTimeout(timeout);
          if (!response) {
            reject(new Error("Speech input start failed"));
            return;
          }
          resolve(response);
        }
      );
    });
  }

  sendChunk(sessionId: string, chunkWithData: AudioChunkWithData): void {
    if (!this.socket?.connected) {
      this.emit(
        "error",
        new Error("Speech input chunk dropped because socket is disconnected.")
      );
      return;
    }

    const { chunk, data } = chunkWithData;
    const payload: SpeechInputAudioChunkPayload = {
      sessionId,
      timestamp: Date.now(),
      duration: chunk.duration,
      sampleRate: chunk.sampleRate,
      channels: chunk.channels,
      samples: chunk.samples,
      data: data.toString("base64"),
    };

    this.socket.emit(
      WS_EVENTS.CLIENT.SPEECH_INPUT_CHUNK,
      payload,
      (response?: SpeechInputChunkResponse) => {
        if (response?.success === false) {
          this.chunkSendFailures += 1;
          // Avoid flooding errors for every chunk rejection.
          if (
            this.chunkSendFailures === 1 ||
            this.chunkSendFailures % 20 === 0
          ) {
            this.emit(
              "error",
              new Error(
                `Speech input chunk rejected by backend: ${response.error || "Unknown error"}`
              )
            );
          }
          return;
        }

        if (response?.success) {
          this.chunkSendFailures = 0;
        }
      }
    );
  }

  async stopSession(sessionId: string): Promise<void> {
    if (!this.socket?.connected) {
      return;
    }

    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error("Speech input stop timeout"));
      }, 10000);

      this.socket?.emit(
        WS_EVENTS.CLIENT.SPEECH_INPUT_STOP,
        { sessionId },
        (response?: { success?: boolean; error?: string }) => {
          clearTimeout(timeout);
          if (response?.success === false) {
            reject(new Error(response.error || "Speech input stop failed"));
            return;
          }
          resolve();
        }
      );
    });
  }

  async disconnect(): Promise<void> {
    if (!this.socket) {
      return;
    }

    this.socket.removeAllListeners();
    this.socket.disconnect();
    this.socket = null;
  }

  destroy(): void {
    this.isDestroyed = true;
    void this.disconnect();
  }

  private authenticateSocket(token: string): Promise<void> {
    if (!this.socket?.connected) {
      return Promise.reject(new Error("Speech input socket is not connected"));
    }

    return new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(
          new Error("Speech input authentication did not complete in time.")
        );
      }, 10000);

      this.socket?.emit(
        WS_EVENTS.CLIENT.AUTHENTICATE,
        { token },
        (response?: { success?: boolean; error?: string }) => {
          clearTimeout(timeout);
          if (!response?.success) {
            reject(new Error(response?.error || "Not authenticated"));
            return;
          }
          resolve();
        }
      );
    });
  }

  private setupEventHandlers(): void {
    if (!this.socket) return;

    this.socket.on(
      WS_EVENTS.SERVER.SPEECH_INPUT_TRANSCRIPT,
      (event: SpeechInputTranscriptEvent) => {
        this.emit("transcript", event);
      }
    );

    this.socket.on(WS_EVENTS.SERVER.SPEECH_INPUT_STOPPED, () => {
      this.emit("stopped");
    });

    this.socket.on(
      WS_EVENTS.SERVER.SPEECH_INPUT_ERROR,
      (event: SpeechInputErrorEvent) => {
        const details = [
          event.code,
          event.status ? `status=${event.status}` : null,
          event.providerCode ? `provider=${event.providerCode}` : null,
          event.requestId ? `requestId=${event.requestId}` : null,
        ]
          .filter(Boolean)
          .join(" ");

        this.emit(
          "error",
          new Error(details ? `${event.message} (${details})` : event.message)
        );
      }
    );

    this.socket.on(WS_EVENTS.SERVER.ERROR, (error: { message?: string }) => {
      this.emit("error", new Error(error.message || "Speech input error"));
    });
  }
}
