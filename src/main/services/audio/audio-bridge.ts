import { spawn, ChildProcess } from "node:child_process";
import path from "node:path";
import { app } from "electron";
import { EventEmitter } from "node:events";
import { existsSync } from "node:fs";
import type {
  AudioChunkWithData,
  CaptureConfig,
  ChunkHeader,
  AudioDevice,
  LogMessage,
  StatusResponse,
  DeviceListResponse,
} from "./types";
import { DEFAULT_CAPTURE_CONFIG } from "./types";

type AudioBridgeEvents = {
  chunk: [AudioChunkWithData];
  status: [StatusResponse];
  devices: [AudioDevice[]];
  error: [Error];
  log: [LogMessage];
  ready: [];
  stopped: [];
};

export class AudioBridge extends EventEmitter<AudioBridgeEvents> {
  private process: ChildProcess | null = null;
  private pendingHeader: ChunkHeader | null = null;
  private isRunning = false;
  private stdoutBuffer = ""; // Buffer for incomplete lines
  private isDestroyed = false;

  /** True if bridge has a live process and can be reused (e.g. after warmup or stop) */
  hasProcess(): boolean {
    return !this.isDestroyed && this.process != null;
  }

  /** True when native capture has started and has not emitted stopped/exit yet. */
  isCapturing(): boolean {
    return !this.isDestroyed && this.isRunning;
  }

  private getBinaryPath(): string {
    const isDev = process.env.NODE_ENV === "development";
    if (isDev) {
      return path.join(
        app.getAppPath(),
        "native",
        "CollabuteAudio",
        ".build",
        "release",
        "collabute-audio"
      );
    }
    const packagedCandidates = [
      path.join(process.resourcesPath, "collabute-audio"),
      path.join(process.resourcesPath, "bin", "collabute-audio"),
    ];

    for (const candidate of packagedCandidates) {
      if (existsSync(candidate)) {
        return candidate;
      }
    }

    return packagedCandidates[0];
  }

  /** Spawn the native binary and wait for ready without starting capture */
  async warmup(): Promise<void> {
    if (this.isDestroyed) {
      throw new Error("AudioBridge has been destroyed");
    }
    if (this.isRunning || this.process) return;

    const binaryPath = this.getBinaryPath();
    console.log("[AudioBridge] Warming up with binary:", binaryPath);

    this.process = spawn(binaryPath, [], {
      stdio: ["pipe", "pipe", "pipe"],
    });

    this.setupProcessHandlers();
    await this.waitForReady();
    console.log("[AudioBridge] Process warmed up and ready");
  }

  async start(config: CaptureConfig = DEFAULT_CAPTURE_CONFIG): Promise<void> {
    if (this.isDestroyed) {
      throw new Error("AudioBridge has been destroyed");
    }
    if (this.isRunning) {
      throw new Error("Audio capture already running");
    }

    // If not pre-warmed, do full spawn + ready flow
    if (!this.process) {
      const binaryPath = this.getBinaryPath();
      console.log("[AudioBridge] Starting with binary:", binaryPath);

      this.process = spawn(binaryPath, [], {
        stdio: ["pipe", "pipe", "pipe"],
      });

      this.setupProcessHandlers();
      await this.waitForReady();
    }

    console.log("[AudioBridge] Process ready, sending start command");
    this.isRunning = true;
    this.sendCommand({ action: "start", config });
  }

  async preflightScreenCapturePermission(): Promise<{
    granted: boolean;
    error?: string;
  }> {
    if (this.isDestroyed) {
      throw new Error("AudioBridge has been destroyed");
    }
    if (this.isRunning) {
      throw new Error("Audio capture already running");
    }

    if (!this.process) {
      await this.warmup();
    }

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        cleanup();
        reject(new Error("Screen capture permission preflight timeout"));
      }, 8000);

      const cleanup = () => {
        clearTimeout(timeout);
        this.off("status", handleStatus);
        this.off("error", handleError);
      };

      const finalize = async (result: { granted: boolean; error?: string }) => {
        cleanup();

        try {
          if (this.isRunning) {
            await this.stop();
          }
        } finally {
          resolve(result);
        }
      };

      const handleStatus = (status: StatusResponse) => {
        void finalize({
          granted: status.isCapturing,
          error: status.error,
        });
      };

      const handleError = (error: Error) => {
        cleanup();
        reject(error);
      };

      this.on("status", handleStatus);
      this.on("error", handleError);

      void this.start({
        sampleRate: DEFAULT_CAPTURE_CONFIG.sampleRate,
        chunkDurationMs: DEFAULT_CAPTURE_CONFIG.chunkDurationMs,
        captureSystemAudio: true,
        captureMicrophone: false,
      }).catch((error) => {
        cleanup();
        reject(error);
      });
    });
  }

  /**
   * Toggle individual capture sources on/off without restarting the binary.
   * Current native binary does not yet recognize this command — the JS side
   * sends it; the Swift process ignores unknown actions. Once the binary
   * supports it, captureSystemAudio: false will stop the ScreenCaptureKit
   * tap while leaving the mic running.
   */
  async updateConfig(partial: Partial<CaptureConfig>): Promise<void> {
    if (this.isDestroyed || !this.process || !this.isRunning) {
      console.warn(
        "[AudioBridge] updateConfig called while not running; ignoring"
      );
      return;
    }
    console.log("[AudioBridge] updateConfig:", partial);
    this.sendCommand({
      action: "update-config",
      update: partial,
    });
  }

  async stop(): Promise<void> {
    if (this.isDestroyed || !this.process || !this.isRunning) return;

    this.sendCommand({ action: "stop", config: null });

    await new Promise<void>((resolve) => {
      const timeout = setTimeout(() => {
        this.forceKill();
        resolve();
      }, 5000);

      this.once("stopped", () => {
        clearTimeout(timeout);
        resolve();
      });
    });
  }

  async listDevices(): Promise<AudioDevice[]> {
    if (this.isDestroyed) {
      throw new Error("AudioBridge has been destroyed");
    }
    return new Promise((resolve, reject) => {
      if (!this.process) {
        const binaryPath = this.getBinaryPath();
        this.process = spawn(binaryPath, [], {
          stdio: ["pipe", "pipe", "pipe"],
        });
        this.setupProcessHandlers();
      }

      const timeout = setTimeout(() => {
        // Cleanup temporary process if timeout
        if (this.process && !this.isRunning) {
          this.process.stdout?.removeAllListeners();
          this.process.stderr?.removeAllListeners();
          this.process.removeAllListeners();
          this.process.kill("SIGKILL");
          this.process = null;
        }
        reject(new Error("Device list timeout"));
      }, 5000);

      this.once("devices", (devices) => {
        clearTimeout(timeout);
        // Cleanup temporary process after getting devices
        if (this.process && !this.isRunning) {
          this.process.stdout?.removeAllListeners();
          this.process.stderr?.removeAllListeners();
          this.process.removeAllListeners();
          this.process.kill("SIGKILL");
          this.process = null;
        }
        resolve(devices);
      });

      this.sendCommand({ action: "list-devices", config: null });
    });
  }

  private setupProcessHandlers(): void {
    if (!this.process) return;

    this.process.stdout?.on("data", (data: Buffer) => {
      this.handleStdout(data.toString());
    });

    this.process.stderr?.on("data", (data: Buffer) => {
      this.handleStderr(data.toString());
    });

    this.process.on("error", (error) => {
      this.emit("error", error);
      this.cleanup();
    });

    this.process.on("exit", (code) => {
      if (code !== 0 && code !== null) {
        this.emit("error", new Error(`Process exited with code ${code}`));
      }
      this.cleanup();
    });
  }

  private handleStdout(data: string): void {
    // Buffer incomplete lines - stdout chunks may split across data events
    this.stdoutBuffer += data;

    // Process complete lines (ending with \n)
    const lines = this.stdoutBuffer.split("\n");

    // Keep the last incomplete line in the buffer
    this.stdoutBuffer = lines.pop() ?? "";

    for (const line of lines) {
      if (!line) continue;

      if (line.startsWith("HEADER:")) {
        const headerJson = line.slice(7);
        try {
          this.pendingHeader = JSON.parse(headerJson) as ChunkHeader;
        } catch {
          this.emit("error", new Error("Invalid header JSON"));
        }
      } else if (line.startsWith("DATA:")) {
        if (this.pendingHeader) {
          const base64Data = line.slice(5);
          const buffer = Buffer.from(base64Data, "base64");

          // Verify we got the expected data length
          const expectedBytes = this.pendingHeader.dataLength;
          if (buffer.length !== expectedBytes) {
            console.warn(
              "[AudioBridge] Data length mismatch: expected",
              expectedBytes,
              "got",
              buffer.length
            );
          }

          this.emit("chunk", {
            chunk: this.pendingHeader.chunk,
            data: buffer,
          });
          this.pendingHeader = null;
        }
      } else if (line.startsWith("JSON:")) {
        const json = line.slice(5);
        try {
          const parsed = JSON.parse(json);
          this.handleJsonMessage(parsed);
        } catch {
          this.emit("error", new Error("Invalid JSON message"));
        }
      }
    }
  }

  private handleStderr(data: string): void {
    const lines = data.split("\n").filter(Boolean);

    for (const line of lines) {
      try {
        const logMessage = JSON.parse(line) as LogMessage;
        this.emit("log", logMessage);

        // Log all levels for debugging
        console.log(
          "[CollabuteAudio]",
          `[${logMessage.level}]`,
          logMessage.message
        );
      } catch {
        console.error("[CollabuteAudio]", line);
      }
    }
  }

  private handleJsonMessage(message: Record<string, unknown>): void {
    if ("status" in message && "isCapturing" in message) {
      const status = message as unknown as StatusResponse;
      this.isRunning = status.isCapturing;
      this.emit("status", status);

      if (status.status === "stopped") {
        this.emit("stopped");
      }
    } else if ("devices" in message) {
      const deviceList = message as unknown as DeviceListResponse;
      this.emit("devices", deviceList.devices);
    } else if ("type" in message && message.type === "pong") {
      this.emit("ready");
    }
  }

  private sendCommand(command: {
    action: string;
    config?: CaptureConfig | null;
    update?: Partial<CaptureConfig>;
  }): void {
    if (!this.process?.stdin?.writable) return;

    const json = JSON.stringify(command);
    this.process.stdin.write(json + "\n");
  }

  private async waitForReady(): Promise<void> {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error("Process startup timeout"));
      }, 5000);

      this.once("ready", () => {
        clearTimeout(timeout);
        resolve();
      });

      this.sendCommand({ action: "ping", config: null });
    });
  }

  private forceKill(): void {
    if (this.process) {
      // Clear event listeners before killing to prevent leaks
      this.process.stdout?.removeAllListeners();
      this.process.stderr?.removeAllListeners();
      this.process.removeAllListeners();
      this.process.kill("SIGKILL");
    }
    this.cleanup();
  }

  private cleanup(): void {
    if (this.isDestroyed) return;
    this.process = null;
    this.isRunning = false;
    this.pendingHeader = null;
    this.stdoutBuffer = "";
  }

  destroy(): void {
    if (this.isDestroyed) return;
    this.isDestroyed = true;
    this.forceKill();
    this.removeAllListeners();
  }
}
