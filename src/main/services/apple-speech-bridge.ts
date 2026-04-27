import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";
import { EventEmitter } from "node:events";
import { existsSync } from "node:fs";
import { app } from "electron";

type AppleSpeechBridgeEvents = {
  ready: [];
  status: [status: NativeSpeechStatus];
  transcript: [event: NativeSpeechTranscript];
  level: [value: number];
  error: [error: Error];
  stopped: [];
  log: [message: NativeLogMessage];
};

interface NativeSpeechStatus {
  type: "speech-status";
  status: "listening" | "stopped" | "error" | "model-loaded";
  error?: string;
  code?: string;
}

interface NativeSpeechTranscript {
  type: "speech-transcript";
  text: string;
  isFinal: boolean;
}

interface NativeSpeechLevel {
  type: "speech-level";
  value: number;
}

interface PongMessage {
  type: "pong";
}

interface NativeLogMessage {
  type: "log";
  level: "info" | "error" | "debug";
  message: string;
  timestamp: number;
}

export class AppleSpeechBridge extends EventEmitter<AppleSpeechBridgeEvents> {
  private process: ChildProcess | null = null;
  private stdoutBuffer = "";
  private isDestroyed = false;

  hasProcess(): boolean {
    return !this.isDestroyed && this.process !== null;
  }

  private getEnvironment(): NodeJS.ProcessEnv {
    const isDev = process.env.NODE_ENV === "development";
    const env: NodeJS.ProcessEnv = { ...process.env };

    if (isDev) {
      const modelsDir = path.join(app.getAppPath(), "resources", "models");
      const modelPath = path.join(modelsDir, "ggml-base.en.bin");
      const metalPath = path.join(modelsDir, "ggml-metal.metal");

      if (existsSync(modelPath)) {
        env.WHISPER_MODEL_PATH = modelPath;
      }
      if (existsSync(metalPath)) {
        env.WHISPER_METAL_PATH = metalPath;
      }
    }
    

    return env;
  }

  async warmup(): Promise<void> {
    if (this.isDestroyed) {
      throw new Error("AppleSpeechBridge has been destroyed");
    }
    if (this.process) {
      return;
    }

    this.process = spawn(this.getBinaryPath(), [], {
      stdio: ["pipe", "pipe", "pipe"],
      env: this.getEnvironment(),
    });
    this.setupProcessHandlers();
    await this.waitForReady();
    await this.warmupModel();
  }

  async start(localeIdentifier?: string): Promise<void> {
    if (this.isDestroyed) {
      throw new Error("AppleSpeechBridge has been destroyed");
    }
    if (!this.process) {
      await this.warmup();
    }

    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        cleanup();
        reject(new Error("Speech dictation startup timeout"));
      }, 10000);

      const handleStatus = (status: NativeSpeechStatus) => {
        if (status.status === "listening") {
          cleanup();
          resolve();
          return;
        }

        if (status.status === "error") {
          cleanup();
          reject(new Error(status.error || "Speech dictation failed."));
        }
      };

      const handleError = (error: Error) => {
        cleanup();
        reject(error);
      };

      const cleanup = () => {
        clearTimeout(timeout);
        this.off("status", handleStatus);
        this.off("error", handleError);
      };

      this.on("status", handleStatus);
      this.on("error", handleError);

      this.sendCommand({
        action: "speech-start",
        config: null,
        speech: { localeIdentifier },
      });
    });
  }

  async stop(): Promise<void> {
    if (this.isDestroyed || !this.process) {
      return;
    }

    this.sendCommand({ action: "speech-stop", config: null, speech: null });

    await new Promise<void>((resolve) => {
      const timeout = setTimeout(resolve, 5000);
      this.once("stopped", () => {
        clearTimeout(timeout);
        resolve();
      });
    });
  }

  private async warmupModel(): Promise<void> {
    await new Promise<void>((resolve) => {
      const timeout = setTimeout(() => {
        cleanup();
        console.warn(
          "[AppleSpeechBridge] Model warmup timed out, dictation may be slow to start"
        );
        resolve();
      }, 30000);

      const handleStatus = (status: NativeSpeechStatus) => {
        if (status.status === "model-loaded") {
          cleanup();
          console.log("[AppleSpeechBridge] Whisper model pre-loaded");
          resolve();
          return;
        }

        if (status.status === "error") {
          cleanup();
          console.warn(
            "[AppleSpeechBridge] Model warmup failed:",
            status.error
          );
          resolve();
        }
      };

      const handleError = (error: Error) => {
        cleanup();
        console.warn("[AppleSpeechBridge] Model warmup error:", error.message);
        resolve();
      };

      const cleanup = () => {
        clearTimeout(timeout);
        this.off("status", handleStatus);
        this.off("error", handleError);
      };

      this.on("status", handleStatus);
      this.on("error", handleError);

      this.sendCommand({ action: "speech-warmup", config: null, speech: null });
    });
  }

  destroy(): void {
    if (this.isDestroyed) {
      return;
    }
    this.isDestroyed = true;

    if (this.process) {
      this.process.stdout?.removeAllListeners();
      this.process.stderr?.removeAllListeners();
      this.process.removeAllListeners();
      this.process.kill("SIGKILL");
      this.process = null;
    }

    this.removeAllListeners();
  }

  private getBinaryPath(): string {
    const isDev = process.env.NODE_ENV === "development";
    const appBundleExecutablePath = path.join(
      app.getAppPath(),
      "resources",
      "helpers",
      "CollabuteSpeechHelper.app",
      "Contents",
      "MacOS",
      "collabute-audio"
    );

    if (isDev && existsSync(appBundleExecutablePath)) {
      return appBundleExecutablePath;
    }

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
      path.join(
        process.resourcesPath,
        "CollabuteSpeechHelper.app",
        "Contents",
        "MacOS",
        "collabute-audio"
      ),
      path.join(
        process.resourcesPath,
        "helpers",
        "CollabuteSpeechHelper.app",
        "Contents",
        "MacOS",
        "collabute-audio"
      ),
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

  private setupProcessHandlers(): void {
    if (!this.process) {
      return;
    }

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
        this.emit("error", new Error(`Speech helper exited with code ${code}`));
      }
      this.cleanup();
    });
  }

  private handleStdout(data: string): void {
    this.stdoutBuffer += data;
    const lines = this.stdoutBuffer.split("\n");
    this.stdoutBuffer = lines.pop() ?? "";

    for (const line of lines) {
      if (!line.startsWith("JSON:")) {
        continue;
      }

      const raw = line.slice(5);
      try {
        const message = JSON.parse(raw) as
          | NativeSpeechStatus
          | NativeSpeechTranscript
          | NativeSpeechLevel
          | PongMessage;
        this.handleJsonMessage(message);
      } catch (error) {
        console.warn("[AppleSpeechBridge] Ignoring invalid JSON message", {
          raw,
          error,
        });
      }
    }
  }

  private handleStderr(data: string): void {
    const lines = data.split("\n").filter(Boolean);
    for (const line of lines) {
      try {
        const message = JSON.parse(line) as NativeLogMessage;
        this.emit("log", message);
        console.log(
          "[AppleSpeechBridge]",
          `[${message.level}]`,
          message.message
        );
      } catch {
        console.warn(
          "[AppleSpeechBridge] Ignoring invalid stderr log line",
          line
        );
      }
    }
  }

  private handleJsonMessage(
    message:
      | NativeSpeechStatus
      | NativeSpeechTranscript
      | NativeSpeechLevel
      | PongMessage
  ): void {
    if (message.type === "pong") {
      this.emit("ready");
      return;
    }

    if (message.type === "speech-status") {
      this.emit("status", message);
      if (message.status === "stopped") {
        this.emit("stopped");
      }
      return;
    }

    if (message.type === "speech-transcript") {
      this.emit("transcript", message);
      return;
    }

    this.emit("level", message.value);
  }

  private sendCommand(command: {
    action: string;
    config: null;
    speech: { localeIdentifier?: string } | null;
  }): void {
    if (!this.process?.stdin?.writable) {
      return;
    }

    this.process.stdin.write(`${JSON.stringify(command)}\n`);
  }

  private async waitForReady(): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error("Speech helper startup timeout"));
      }, 5000);

      this.once("ready", () => {
        clearTimeout(timeout);
        resolve();
      });

      this.sendCommand({ action: "ping", config: null, speech: null });
    });
  }

  private cleanup(): void {
    if (this.isDestroyed) {
      return;
    }

    this.process = null;
    this.stdoutBuffer = "";
  }
}
