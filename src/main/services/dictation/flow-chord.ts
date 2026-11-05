/**
 * Flow's chord on Windows (WINDOWS_FLOW_ACCELERATOR): registers it as a
 * global shortcut, turns presses into Flow's next step, and says whether it
 * is working. Everything that touches Electron or Win32 is injected, so the
 * real class is unit tested (flow-chord.test.ts) and driven by the Windows
 * HUD smoke test through the same code path the app uses.
 */
import {
  flowChordAction,
  type FlowChordAction,
  type FlowChordState,
} from "./voice-platform";

export interface FlowChordDeps {
  /** globalShortcut.register: false (or a throw) when another app has it. */
  register: (accelerator: string, onPress: () => void) => boolean;
  unregister: (accelerator: string) => void;
  /**
   * Whether the chord's last key is physically down now, or null when that
   * can't be read. Windows: GetAsyncKeyState on that key.
   */
  keyDown: (accelerator: string) => boolean | null;
  now: () => number;
  setInterval: (run: () => void, ms: number) => unknown;
  clearInterval: (handle: unknown) => void;
  log?: (message: string, error?: unknown) => void;
  /** Something the user should know about (falls back to `log`). */
  warn?: (message: string) => void;
}

/** What a press acts on: the controller's session, read at press time. */
export interface FlowChordTarget {
  /** Presses do nothing (disposed, or a shortcut is being captured). */
  paused: () => boolean;
  state: () => FlowChordState;
  hangUp: () => void;
  cutOff: () => void;
  finish: () => void;
  start: () => void;
}

export type FlowChordStatus = "off" | "listening" | "failed";

/** How often a held chord is checked for its release. */
export const FLOW_CHORD_RELEASE_POLL_MS = 30;
/**
 * Without a readable key state, events closer together than this are one
 * hold: it covers the longest keyboard repeat delay Windows offers (1 s).
 */
export const FLOW_CHORD_REPEAT_GAP_MS = 1100;

export class FlowChord {
  private registered: string | null = null;
  private status: FlowChordStatus = "off";
  /** The accepted press's key hasn't been seen up since. */
  private held = false;
  private lastEventAt = Number.NEGATIVE_INFINITY;
  private releasePoll: unknown = null;
  /** Raw presses from the OS, repeats included (smoke test, logs). */
  rawPresses = 0;

  constructor(
    private readonly deps: FlowChordDeps,
    private readonly target: FlowChordTarget
  ) {}

  get current(): FlowChordStatus {
    return this.status;
  }

  get accelerator(): string | null {
    return this.registered;
  }

  /** Registers the chord. False when it couldn't be; status says "failed". */
  start(accelerator: string): boolean {
    if (this.registered === accelerator) return true;
    this.stop();
    let ok = false;
    try {
      ok = this.deps.register(accelerator, () => this.press());
    } catch (error) {
      this.deps.log?.(`[VoiceAgent] Could not register ${accelerator}`, error);
    }
    if (!ok) {
      this.status = "failed";
      (this.deps.warn ?? this.deps.log)?.(
        `[VoiceAgent] ${accelerator} is taken by another app; Flow's shortcut is off`
      );
      return false;
    }
    this.registered = accelerator;
    this.status = "listening";
    this.deps.log?.(`[VoiceAgent] Listening for ${accelerator}`);
    return true;
  }

  /** Unregisters it. The status becomes "off" unless it had failed. */
  stop(): void {
    this.stopReleasePoll();
    this.held = false;
    const accelerator = this.registered;
    this.registered = null;
    if (this.status === "listening") this.status = "off";
    if (!accelerator) return;
    try {
      this.deps.unregister(accelerator);
    } catch (error) {
      this.deps.log?.(
        `[VoiceAgent] Could not unregister ${accelerator}`,
        error
      );
    }
  }

  /** Flow is off on purpose (signed out, or dictation uses its gesture). */
  turnOff(): void {
    this.stop();
    this.status = "off";
  }

  /**
   * One event from the OS for the chord. A held chord can repeat (Windows
   * sends WM_HOTKEY for each keyboard repeat), so a hold counts as one press:
   * nothing else counts until the key has been let go.
   */
  press(): FlowChordAction | "repeat" {
    this.rawPresses += 1;
    const now = this.deps.now();
    const sinceLast = now - this.lastEventAt;
    this.lastEventAt = now;
    if (this.held) {
      const down = this.registered ? this.deps.keyDown(this.registered) : null;
      if (down === true) return "repeat";
      if (down === null && sinceLast < FLOW_CHORD_REPEAT_GAP_MS) {
        return "repeat";
      }
    }
    this.held = true;
    this.watchRelease();
    if (this.target.paused()) return "ignore";
    const action = flowChordAction(this.target.state());
    if (action === "hang-up") this.target.hangUp();
    else if (action === "cut-off") this.target.cutOff();
    else if (action === "finish") this.target.finish();
    else if (action === "start") this.target.start();
    return action;
  }

  /** Polls the key until it is up, so the next real press counts. */
  private watchRelease(): void {
    const accelerator = this.registered;
    if (!accelerator || this.deps.keyDown(accelerator) === null) {
      // No key state: the time gap in press() decides instead.
      return;
    }
    if (this.releasePoll !== null) return;
    this.releasePoll = this.deps.setInterval(() => {
      if (this.deps.keyDown(accelerator) === true) return;
      this.held = false;
      this.stopReleasePoll();
    }, FLOW_CHORD_RELEASE_POLL_MS);
  }

  private stopReleasePoll(): void {
    if (this.releasePoll === null) return;
    this.deps.clearInterval(this.releasePoll);
    this.releasePoll = null;
  }
}

/**
 * The virtual-key code of an accelerator's last key (Space, A–Z, 0–9,
 * F1–F24), for reading whether it is held. Null for anything else.
 */
export function acceleratorKeyVk(accelerator: string): number | null {
  const key = accelerator.split("+").pop()?.trim() ?? "";
  if (/^space$/i.test(key)) return 0x20;
  if (/^[a-z]$/i.test(key)) return key.toUpperCase().charCodeAt(0);
  if (/^[0-9]$/.test(key)) return key.charCodeAt(0);
  const fn = /^F([1-9]|1[0-9]|2[0-4])$/i.exec(key);
  if (fn) return 0x70 + Number(fn[1]) - 1;
  return null;
}
