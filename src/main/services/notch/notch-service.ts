import * as electron from "electron";
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import {
  parseNotchOutput,
  type NotchHudState,
} from "../../../shared/types/notch";
import type { HelperSurface } from "../../../shared/surfaces";
import type { NotchJobsMessage } from "../voice/agent-jobs-service";
import { notchStrings, type NotchStrings } from "./notch-strings";
import { WindowsHud } from "./windows-hud";
import { createElectronHudDeps } from "./windows-hud-electron";
import { isWindowsHudEnabled } from "./windows-hud-model";

const BINARY = "collabute-notch";
const MAX_RESTARTS = 3;
const RESTART_WINDOW_MS = 60_000;
const LEVEL_INTERVAL_MS = 1000 / 30;

/**
 * Runs the native notch HUD (native/CollabuteNotch) and feeds it state as
 * JSON lines on stdin. The helper only draws; this side owns the state.
 * If the helper is missing or keeps crashing, isAvailable() turns false and
 * callers fall back to their Electron overlays.
 *
 * On Windows the same calls drive an Electron window instead (windows-hud.ts).
 * COLLABUTE_WINDOWS_HUD=0 turns it off: then isAvailable() is false, no window
 * is made, and callers use their own overlay.
 */
export interface NotchServiceOptions {
  platform?: string;
  env?: Readonly<Record<string, string | undefined>>;
  /** Makes the Windows HUD; only called on Windows, the first time it's used. */
  createWindowsHud?: () => WindowsHud;
  /** The helper's own words in the app's language; read on each state. */
  strings?: () => NotchStrings;
}

/** The stdin line that gives the helper its own words. */
export interface NotchStringsMessage {
  type: "strings";
  strings: NotchStrings;
}

export interface NotchSurfaceMessage {
  type: "surface";
  /** Absent clears the surface. */
  surface?: HelperSurface;
  strings?: NotchStrings;
}

/** The stdin line that shows (or clears) a surface, with the helper's words. */
export function notchSurfaceMessage(
  surface: HelperSurface | null,
  strings: NotchStrings | null
): NotchSurfaceMessage {
  return {
    type: "surface",
    ...(surface ? { surface } : {}),
    ...(strings ? { strings } : {}),
  };
}

export class NotchService {
  private child: ChildProcessWithoutNullStreams | null = null;
  private state: NotchHudState = { kind: "idle" };
  private restarts: number[] = [];
  private failed = false;
  private stopped = false;
  private lastLevelAt = 0;
  private jobs: NotchJobsMessage | null = null;
  private surface: HelperSurface | null = null;
  /** The helper's own words, in the app's language; sent with each surface. */
  private strings: NotchStrings | null = null;
  /** What the running helper last got as its words, to send only changes. */
  private sentStrings: string | null = null;
  private readonly actionListeners = new Set<(id: string) => void>();
  private readonly stateListeners = new Set<(state: NotchHudState) => void>();
  private readonly audioRouteListeners = new Set<(headphones: boolean) => void>();
  /** Accessibility requests waiting for the helper's answer, by id. */
  private readonly axPending = new Map<
    string,
    { resolve: (body: Record<string, unknown>) => void; timer: NodeJS.Timeout }
  >();
  private axCounter = 0;
  /** undefined until first asked; null when the Windows HUD is off. */
  private windowsHudBackend: WindowsHud | null | undefined;
  /** Windows: the key that ends a Flow turn, while Flow's chord listens. */
  private flowEndKey: string | null = null;

  constructor(private readonly options: NotchServiceOptions = {}) {}

  /** The Windows HUD, on Windows unless its switch turns it off. */
  private windowsHud(): WindowsHud | null {
    if (this.windowsHudBackend !== undefined) return this.windowsHudBackend;
    const enabled = isWindowsHudEnabled(
      this.options.platform ?? process.platform,
      this.options.env ?? process.env
    );
    if (!enabled) {
      this.windowsHudBackend = null;
      return null;
    }
    const hud = this.options.createWindowsHud
      ? this.options.createWindowsHud()
      : createDefaultWindowsHud(() => this.flowEndKey);
    hud.onAction((id) => {
      for (const listener of this.actionListeners) listener(id);
    });
    this.windowsHudBackend = hud;
    return hud;
  }

  /**
   * Windows: the key that ends a Flow turn, shown on the HUD's listening
   * card ("Ctrl+Alt+Space end"); null while Flow's chord isn't listening,
   * so the card never names a key that does nothing.
   */
  setFlowEndKey(key: string | null): void {
    this.flowEndKey = key;
  }

  isAvailable(): boolean {
    const hud = this.windowsHud();
    if (hud) return !this.stopped && hud.isAvailable();
    return this.helperAvailable();
  }

  /** The Mac helper is there to run. */
  private helperAvailable(): boolean {
    return (
      process.platform === "darwin" &&
      !this.failed &&
      !this.stopped &&
      existsSync(this.binaryPath())
    );
  }

  setState(state: NotchHudState): void {
    this.state = state;
    for (const listener of this.stateListeners) listener(state);
    const hud = this.windowsHud();
    if (hud) {
      if (!this.stopped) hud.setState(state);
      return;
    }
    if (!this.ensureRunning()) return;
    // Every state can show "Listening…" or "Working…", so the helper gets
    // the app's words first; a language change reaches it on the next state.
    this.syncStrings();
    this.write({ type: "state", state });
  }

  /** Sends the helper its words when they differ from what it last got. */
  private syncStrings(): void {
    if (!this.child) return;
    const strings = this.currentStrings();
    const key = JSON.stringify(strings);
    if (key === this.sentStrings) return;
    this.sentStrings = key;
    const message: NotchStringsMessage = { type: "strings", strings };
    this.write(message);
  }

  /** Background jobs for the idle notch and its tray. */
  setJobs(jobs: NotchJobsMessage): void {
    this.jobs = jobs;
    const hud = this.windowsHud();
    if (hud) {
      if (!this.stopped) hud.setJobs(jobs);
      return;
    }
    if (!this.ensureRunning()) return;
    this.write({ type: "jobs", ...jobs });
  }

  /**
   * A surface for the notch to draw, or null to clear it. `strings` are the
   * words the helper draws itself (Cc, Listening…), in the app's language;
   * the helper keeps English when they're absent.
   */
  setSurface(surface: HelperSurface | null, strings?: NotchStrings): void {
    this.surface = surface;
    if (strings) this.strings = strings;
    // The words always go out as they are now: a cached set from an earlier
    // surface would put the helper back on a language the app left.
    this.strings = this.currentStrings();
    if (!surface && !this.child) return;
    if (!this.ensureRunning()) return;
    this.write(this.surfaceMessage());
  }

  private surfaceMessage(): NotchSurfaceMessage {
    const strings = this.currentStrings();
    this.strings = strings;
    // The helper takes these as its words, so the next state needn't resend.
    if (this.child) this.sentStrings = JSON.stringify(strings);
    return notchSurfaceMessage(this.surface, strings);
  }

  private currentStrings(): NotchStrings {
    return (this.options.strings ?? notchStrings)();
  }

  /** Mic or playback level, 0–1. Throttled to the notch's 30Hz redraw. */
  setLevel(value: number): void {
    const now = Date.now();
    if (now - this.lastLevelAt < LEVEL_INTERVAL_MS) return;
    this.lastLevelAt = now;
    const hud = this.windowsHud();
    if (hud) {
      if (!this.stopped) hud.setLevel(value);
      return;
    }
    if (!this.child) return;
    this.write({ type: "level", value: Math.max(0, Math.min(1, value)) });
  }

  /**
   * An Accessibility request for Flow's agents in computer mode (see
   * native/CollabuteNotch/Sources/CollabuteNotch/Accessibility.swift). Resolves
   * the helper's answer, or `{ ok: false, code }` when it can't be reached.
   */
  ax(
    op: string,
    args: Record<string, unknown> = {},
    timeoutMs = 20_000
  ): Promise<Record<string, unknown>> {
    if (!this.ensureRunning()) {
      return Promise.resolve({
        ok: false,
        code: "HELPER_UNAVAILABLE",
        error: "Mac app control isn't available on this Mac.",
      });
    }
    const id = `ax-${++this.axCounter}`;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.axPending.delete(id);
        resolve({
          ok: false,
          code: "TIMEOUT",
          error: "The app didn't answer in time.",
        });
      }, timeoutMs);
      timer.unref?.();
      this.axPending.set(id, { resolve, timer });
      this.write({ type: "ax", ax: { ...args, id, op } });
    });
  }

  private settleAx(id: string, body: Record<string, unknown>): void {
    const pending = this.axPending.get(id);
    if (!pending) return;
    this.axPending.delete(id);
    clearTimeout(pending.timer);
    pending.resolve(body);
  }

  /**
   * Opens or closes the job tray. The Mac opens it on hover, so this only
   * does something on the Windows HUD. Returns whether the tray is open.
   */
  toggleJobs(): boolean {
    const hud = this.windowsHud();
    if (!hud || this.stopped) return false;
    return hud.toggleJobs();
  }

  /** The Windows HUD when it's on, for the smoke harness. */
  windowsHudForTesting(): WindowsHud | null {
    return this.windowsHud();
  }

  /** A card button was clicked. Returns an unsubscribe function. */
  /** The last state set, whether or not the helper is drawing it. */
  getState(): NotchHudState {
    return this.state;
  }

  /** Every state change, for the main window's mirror of the notch. */
  onState(listener: (state: NotchHudState) => void): () => void {
    this.stateListeners.add(listener);
    return () => this.stateListeners.delete(listener);
  }

  onAction(listener: (id: string) => void): () => void {
    this.actionListeners.add(listener);
    return () => this.actionListeners.delete(listener);
  }

  /** The output switched to or from headphones. Returns an unsubscribe function. */
  onAudioRoute(listener: (headphones: boolean) => void): () => void {
    this.audioRouteListeners.add(listener);
    return () => this.audioRouteListeners.delete(listener);
  }

  stop(): void {
    this.stopped = true;
    if (this.windowsHudBackend) this.windowsHudBackend.stop();
    const child = this.child;
    this.child = null;
    // Closing stdin makes the helper exit on its own.
    child?.stdin.end();
    setTimeout(() => child?.kill(), 1_000).unref();
  }

  private ensureRunning(): boolean {
    if (this.child) return true;
    if (!this.helperAvailable()) return false;

    const binaryPath = this.binaryPath();
    const child = spawn(binaryPath, [], { stdio: ["pipe", "pipe", "pipe"] });
    this.child = child;
    // A restarted helper starts empty; give it its words, the jobs and the
    // surface again.
    this.sentStrings = null;
    this.syncStrings();
    if (this.jobs) this.write({ type: "jobs", ...this.jobs });
    if (this.surface) this.write(this.surfaceMessage());

    createInterface({ input: child.stdout }).on("line", (line) => {
      const message = parseNotchOutput(line);
      if (message?.type === "ready") console.log("[Notch] ready", line);
      if (message?.type === "action") {
        for (const listener of this.actionListeners) listener(message.id);
      }
      if (message?.type === "ax_result")
        this.settleAx(message.id, message.body);
      if (message?.type === "audioRoute") {
        console.log(
          `[Notch] audio output: ${message.name || "unknown"}${message.headphones ? " (headphones)" : ""}`
        );
        for (const listener of this.audioRouteListeners) listener(message.headphones);
      }
    });
    child.stderr.on("data", (chunk: Buffer) => {
      console.warn("[Notch]", chunk.toString().trim());
    });
    child.stdin.on("error", () => {
      // The helper exited; the exit handler decides whether to restart.
    });
    child.on("exit", (code, signal) => {
      if (this.child === child) this.child = null;
      for (const id of [...this.axPending.keys()]) {
        this.settleAx(id, {
          ok: false,
          code: "HELPER_EXITED",
          error: "Mac app control stopped.",
        });
      }
      if (this.stopped) return;
      console.warn(`[Notch] helper exited (code ${code}, signal ${signal})`);
      this.recordCrash();
      if (!this.failed && this.state.kind !== "idle") {
        this.setState(this.state);
      } else if (!this.failed && this.surface) {
        // Nothing else would start it again, and a draft is on screen.
        this.ensureRunning();
      }
    });
    child.on("error", (error) => {
      console.warn("[Notch] could not start helper", error);
      if (this.child === child) this.child = null;
      this.failed = true;
    });
    return true;
  }

  private recordCrash(): void {
    const now = Date.now();
    this.restarts = [
      ...this.restarts.filter((at) => now - at < RESTART_WINDOW_MS),
      now,
    ];
    if (this.restarts.length > MAX_RESTARTS) {
      console.warn("[Notch] helper keeps crashing; using the classic overlay");
      this.failed = true;
    }
  }

  private write(message: unknown): void {
    const stdin = this.child?.stdin;
    if (!stdin || stdin.destroyed) return;
    stdin.write(`${JSON.stringify(message)}\n`);
  }

  private binaryPath(): string {
    if (!electron.app.isPackaged) {
      return path.join(
        electron.app.getAppPath(),
        "native",
        "CollabuteNotch",
        ".build",
        "release",
        BINARY
      );
    }
    // Forge copies extra resources by basename; electron-builder keeps bin/.
    const candidates = [
      path.join(process.resourcesPath, BINARY),
      path.join(process.resourcesPath, "bin", BINARY),
    ];
    return (
      candidates.find((candidate) => existsSync(candidate)) ?? candidates[0]
    );
  }
}

/** Only called on Windows (switch not off), the first time the HUD is used. */
function createDefaultWindowsHud(endKey: () => string | null): WindowsHud {
  return new WindowsHud(createElectronHudDeps(), { endKey });
}

export const notchService = new NotchService();
