import { spawn, type ChildProcess } from "node:child_process";
import { EventEmitter } from "node:events";
import { existsSync } from "node:fs";
import path from "node:path";
import { app } from "electron";
import type {
  SpeakerObservationEvent,
  SpeakerObservationMethod,
  SpeakerObserverApp,
} from "../../../shared/types";

export interface SpeakerObserverHint {
  app: SpeakerObserverApp | null;
  meetingUrl: string | null;
  selfName: string | null;
}

export interface SpeakerObserverStatus {
  type: "status";
  state: "searching" | "watching" | "stopped";
  app: SpeakerObserverApp | null;
  method: SpeakerObservationMethod | null;
  windowTitle: string | null;
}

export interface SpeakerObserverObservation {
  type: "observation";
  event: SpeakerObservationEvent;
  app: SpeakerObserverApp;
  method: SpeakerObservationMethod;
}

interface SpeakerObserverLog {
  type: "log";
  level: "info" | "warn" | "error";
  message: string;
}

type SpeakerObserverEvents = {
  status: [SpeakerObserverStatus];
  observation: [SpeakerObserverObservation];
};

interface SpeakerObserverBridgeOptions {
  binaryPath?: string;
  spawnProcess?: typeof spawn;
  restartDelaysMs?: number[];
  stopTimeoutMs?: number;
}

/** Waits before restarting a helper that crashed; the last one repeats. */
const DEFAULT_RESTART_DELAYS_MS = [1_000, 2_000, 5_000, 10_000, 30_000];
/** A helper that ran this long before crashing restarts from the first delay. */
const STABLE_RUN_MS = 60_000;

/**
 * Runs collabute-speakers, the native helper that watches the meeting window
 * and reports who it shows as speaking. Restarts it with backoff if it dies
 * while a recording wants it.
 */
export class SpeakerObserverBridge extends EventEmitter<SpeakerObserverEvents> {
  private process: ChildProcess | null = null;
  private hint: SpeakerObserverHint | null = null;
  private stdoutBuffer = "";
  private restartTimer: NodeJS.Timeout | null = null;
  private restartAttempt = 0;
  private startedAt = 0;
  private readonly restartDelaysMs: number[];
  private readonly stopTimeoutMs: number;

  constructor(private readonly options: SpeakerObserverBridgeOptions = {}) {
    super();
    this.restartDelaysMs = options.restartDelaysMs ?? DEFAULT_RESTART_DELAYS_MS;
    this.stopTimeoutMs = options.stopTimeoutMs ?? 3_000;
  }

  isRunning(): boolean {
    return this.hint !== null;
  }

  start(hint: SpeakerObserverHint): void {
    this.hint = hint;
    this.restartAttempt = 0;
    if (this.process) {
      this.sendStart();
      return;
    }
    this.spawnHelper();
  }

  async stop(): Promise<void> {
    this.hint = null;
    this.clearRestartTimer();
    const child = this.process;
    if (!child) return;

    await new Promise<void>((resolve) => {
      const finish = () => {
        clearTimeout(timer);
        child.off("exit", finish);
        this.off("status", onStatus);
        resolve();
      };
      const onStatus = (status: SpeakerObserverStatus) => {
        if (status.state === "stopped") finish();
      };
      const timer = setTimeout(finish, this.stopTimeoutMs);
      child.once("exit", finish);
      this.on("status", onStatus);
      this.write({ action: "stop" });
    });
    this.release(child);
  }

  destroy(): void {
    this.hint = null;
    this.clearRestartTimer();
    if (this.process) this.release(this.process);
    this.removeAllListeners();
  }

  private spawnHelper(): void {
    const binaryPath =
      this.options.binaryPath ?? getSpeakerObserverBinaryPath();
    const child = (this.options.spawnProcess ?? spawn)(binaryPath, [], {
      stdio: ["pipe", "pipe", "pipe"],
    });
    this.process = child;
    this.stdoutBuffer = "";
    this.startedAt = Date.now();

    child.stdout?.on("data", (data: Buffer) =>
      this.handleStdout(data.toString())
    );
    child.stderr?.on("data", (data: Buffer) => {
      console.error("[CollabuteSpeakers]", data.toString().trim());
    });
    child.on("error", (error) => {
      console.error("[SpeakerObserverBridge] Helper failed:", error.message);
      // It never started (missing binary): nothing to stop or restart.
      if (child.pid === undefined && this.process === child)
        this.release(child);
    });
    child.on("exit", (code, signal) => this.handleExit(child, code, signal));
    this.sendStart();
  }

  private sendStart(): void {
    if (!this.hint) return;
    this.write({ action: "start", hint: this.hint });
  }

  private handleStdout(data: string): void {
    this.stdoutBuffer += data;
    const lines = this.stdoutBuffer.split("\n");
    this.stdoutBuffer = lines.pop() ?? "";

    for (const line of lines) {
      if (!line.trim()) continue;
      let message:
        | SpeakerObserverStatus
        | SpeakerObserverObservation
        | SpeakerObserverLog;
      try {
        message = JSON.parse(line);
      } catch {
        console.warn(
          "[SpeakerObserverBridge] Unreadable helper line:",
          line.slice(0, 200)
        );
        continue;
      }
      if (message.type === "observation") {
        this.emit("observation", message);
      } else if (message.type === "status") {
        console.log(
          "[SpeakerObserverBridge] Status:",
          message.state,
          message.app ?? "",
          message.windowTitle ?? ""
        );
        this.emit("status", message);
      } else if (message.type === "log") {
        const log =
          message.level === "error"
            ? console.error
            : message.level === "warn"
              ? console.warn
              : console.log;
        log("[CollabuteSpeakers]", message.message);
      }
    }
  }

  private handleExit(
    child: ChildProcess,
    code: number | null,
    signal: NodeJS.Signals | null
  ): void {
    if (this.process !== child) return;
    this.process = null;
    if (!this.hint) return;

    if (Date.now() - this.startedAt >= STABLE_RUN_MS) this.restartAttempt = 0;
    const delay =
      this.restartDelaysMs[
        Math.min(this.restartAttempt, this.restartDelaysMs.length - 1)
      ];
    this.restartAttempt += 1;
    console.warn(
      `[SpeakerObserverBridge] Helper exited (code ${code}, signal ${signal}); restarting in ${delay} ms`
    );
    this.restartTimer = setTimeout(() => {
      this.restartTimer = null;
      if (this.hint && !this.process) this.spawnHelper();
    }, delay);
  }

  private write(
    command: { action: "start"; hint: SpeakerObserverHint } | { action: "stop" }
  ): void {
    if (!this.process?.stdin?.writable) return;
    this.process.stdin.write(`${JSON.stringify(command)}\n`);
  }

  private release(child: ChildProcess): void {
    if (this.process === child) this.process = null;
    child.stdout?.removeAllListeners();
    child.stderr?.removeAllListeners();
    child.removeAllListeners();
    child.stdin?.end();
    if (child.exitCode === null && child.signalCode === null)
      child.kill("SIGKILL");
  }

  private clearRestartTimer(): void {
    if (!this.restartTimer) return;
    clearTimeout(this.restartTimer);
    this.restartTimer = null;
  }
}

function getSpeakerObserverBinaryPath(): string {
  if (process.env.NODE_ENV === "development") {
    return path.join(
      app.getAppPath(),
      "native",
      "CollabuteAudio",
      ".build",
      "release",
      "collabute-speakers"
    );
  }
  const packagedCandidates = [
    path.join(process.resourcesPath, "bin", "collabute-speakers"),
    path.join(process.resourcesPath, "collabute-speakers"),
  ];
  return (
    packagedCandidates.find((candidate) => existsSync(candidate)) ??
    packagedCandidates[0]
  );
}

/** Which app a meeting link opens in, as the helper's start hint. */
export function speakerObserverAppFromUrl(
  meetingUrl: string | null | undefined
): SpeakerObserverApp | null {
  if (!meetingUrl) return null;
  let host: string;
  try {
    host = new URL(meetingUrl).hostname.toLowerCase();
  } catch {
    return null;
  }
  if (host === "meet.google.com") return "meet";
  if (host === "zoom.us" || host.endsWith(".zoom.us")) return "zoom";
  if (
    host.startsWith("teams.") &&
    (host.endsWith(".microsoft.com") || host.endsWith(".live.com"))
  )
    return "teams";
  if (host === "webex.com" || host.endsWith(".webex.com")) return "webex";
  if (host === "slack.com" || host.endsWith(".slack.com")) return "slack";
  return null;
}
