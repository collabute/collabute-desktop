/**
 * The voice HUD on Windows: the same states the Mac notch helper draws
 * (native/CollabuteNotch), in a transparent, click-through Electron window
 * at the top centre of the work area. NotchService drives it when the
 * COLLABUTE_WINDOWS_HUD switch is on (windows-hud-model.ts).
 *
 * The window never takes focus: dictation pastes into the app the user is
 * typing in. It ignores the mouse except over its own buttons and job rows,
 * and only accepts action ids the current view offers.
 *
 * Electron lives behind WindowsHudDeps (windows-hud-electron.ts), so this
 * file runs under bun:test with fakes.
 */
import type { NotchHudState } from "../../../shared/types/notch";
import {
  HIDDEN_HUD_VIEW,
  HUD_CHANNELS,
  hudActionIds,
  parseHudActionId,
  type HudRect,
  type HudView,
} from "../../../shared/windows-hud";
import type { NotchJobsMessage } from "../voice/agent-jobs-service";
import {
  buildHudView,
  hudWindowBounds,
  HudStepTracker,
  HudTrayController,
  resolveHudDisplay,
  sameRect,
  type HudDisplay,
  type HudTranslate,
} from "./windows-hud-model";

/** The few things the HUD needs from its BrowserWindow. */
export interface HudWindow {
  isDestroyed(): boolean;
  isVisible(): boolean;
  showInactive(): void;
  hide(): void;
  destroy(): void;
  getBounds(): HudRect;
  setBounds(bounds: HudRect): void;
  setIgnoreMouseEvents(ignore: boolean, options?: { forward: boolean }): void;
  send(channel: string, payload: unknown): void;
}

/** What the window reports back; every value is untrusted. */
export interface HudWindowEvents {
  onReady(): void;
  onHover(id: unknown): void;
  onAction(id: unknown): void;
  /** The window or its renderer is gone. */
  onClosed(crashed: boolean): void;
}

export interface WindowsHudDeps {
  /** Page and preload are where the build put them. */
  assetsAvailable(): boolean;
  createWindow(events: HudWindowEvents): HudWindow;
  displays(): HudDisplay[];
  cursor(): { x: number; y: number };
  /** Calls back when displays are added, removed or change. Returns an unsubscribe. */
  onDisplaysChanged(listener: () => void): () => void;
  /** Any mouse button down right now; null when it can't be read. */
  pointerDown(): boolean | null;
  translate: HudTranslate;
  direction(): "ltr" | "rtl";
  now?: () => number;
  log?: (message: string, ...rest: unknown[]) => void;
}

export interface WindowsHudOptions {
  /** The key that ends a Flow turn, shown under the transcript (stage 3). */
  endKey?: string;
}

/** How long the card has to animate out before the window hides. */
const HIDE_DELAY_MS = 160;
/** How often the open tray checks for a click elsewhere. */
const POINTER_POLL_MS = 30;
const MAX_CRASHES = 3;
const CRASH_WINDOW_MS = 60_000;

export class WindowsHud {
  private state: NotchHudState = { kind: "idle" };
  private stateKey = JSON.stringify(this.state);
  private jobs: NotchJobsMessage | null = null;
  private readonly steps = new HudStepTracker();
  private readonly tray = new HudTrayController();
  private view: HudView = HIDDEN_HUD_VIEW;
  private allowed = new Set<string>();
  private hovered: string | null = null;
  private window: HudWindow | null = null;
  private ready = false;
  private displayId: number | null = null;
  private hideTimer: ReturnType<typeof setTimeout> | null = null;
  private pointerPoll: ReturnType<typeof setInterval> | null = null;
  private pointerWasDown = false;
  private unsubscribeDisplays: (() => void) | null = null;
  private crashes: number[] = [];
  private failed = false;
  private stopped = false;
  private readonly actionListeners = new Set<(id: string) => void>();

  constructor(
    private readonly deps: WindowsHudDeps,
    private readonly options: WindowsHudOptions = {}
  ) {}

  isAvailable(): boolean {
    return !this.failed && !this.stopped && this.deps.assetsAvailable();
  }

  setState(state: NotchHudState): void {
    const key = JSON.stringify(state);
    if (key === this.stateKey) return;
    const previous = this.state;
    this.steps.apply(previous, state);
    this.state = state;
    this.stateKey = key;
    if (state.kind !== "idle") this.tray.close();
    this.render();
  }

  setJobs(jobs: NotchJobsMessage): void {
    this.jobs = jobs;
    if (jobs.items.length === 0) this.tray.close();
    this.render();
  }

  /** Mic or speaker level, 0–1. Only sent while something is on screen. */
  setLevel(value: number): void {
    if (!this.ready || this.view.shape === "hidden") return;
    const window = this.liveWindow();
    if (!window) return;
    window.send(HUD_CHANNELS.level, Math.max(0, Math.min(1, value)));
  }

  /**
   * Opens or closes the job tray over an idle HUD. Returns whether it's open.
   * There's nothing to hover at rest on Windows, so this is the only way in.
   */
  toggleJobs(): boolean {
    if (this.state.kind !== "idle" || !this.jobs?.items.length) {
      this.tray.close();
      this.render();
      return false;
    }
    const open = this.tray.toggle(this.now());
    this.render();
    return open;
  }

  onAction(listener: (id: string) => void): () => void {
    this.actionListeners.add(listener);
    return () => this.actionListeners.delete(listener);
  }

  stop(): void {
    this.stopped = true;
    this.stopPointerPoll();
    this.clearHideTimer();
    this.unsubscribeDisplays?.();
    this.unsubscribeDisplays = null;
    const window = this.window;
    this.window = null;
    this.ready = false;
    if (window && !window.isDestroyed()) window.destroy();
  }

  /** The view on screen, for tests and the smoke harness. */
  currentView(): HudView {
    return this.view;
  }

  /** The action id under the pointer, for tests and the smoke harness. */
  hoveredAction(): string | null {
    return this.hovered;
  }

  isTrayOpen(): boolean {
    return this.tray.open;
  }

  /** The window, once made. For the smoke harness only. */
  windowForTesting(): HudWindow | null {
    return this.liveWindow();
  }

  private now(): number {
    return this.deps.now?.() ?? Date.now();
  }

  private log(message: string, ...rest: unknown[]): void {
    (this.deps.log ?? console.warn)(`[WindowsHud] ${message}`, ...rest);
  }

  private liveWindow(): HudWindow | null {
    const window = this.window;
    return window && !window.isDestroyed() ? window : null;
  }

  private render(): void {
    if (this.stopped) return;
    const wasHidden = this.view.shape === "hidden";
    const view = buildHudView({
      state: this.state,
      jobs: this.jobs,
      trayOpen: this.tray.open,
      steps: this.steps,
      t: this.deps.translate,
      dir: this.deps.direction(),
      ...(this.options.endKey ? { endKey: this.options.endKey } : {}),
    });
    this.view = view;
    this.allowed = hudActionIds(view);
    if (this.hovered && !this.allowed.has(this.hovered)) this.setHovered(null);

    if (this.tray.open) this.startPointerPoll();
    else this.stopPointerPoll();

    if (view.shape === "hidden") {
      // Nothing on screen; a window that was never made stays unmade.
      const window = this.liveWindow();
      if (window && this.ready) window.send(HUD_CHANNELS.view, view);
      this.scheduleHide();
      return;
    }

    if (!this.isAvailable()) return;
    this.clearHideTimer();
    const window = this.ensureWindow();
    if (!window) return;
    if (wasHidden || !window.isVisible()) this.place(window, true);
    if (!this.ready) return; // onReady sends the latest view.
    window.send(HUD_CHANNELS.view, view);
    if (!window.isVisible()) window.showInactive();
  }

  private ensureWindow(): HudWindow | null {
    const existing = this.liveWindow();
    if (existing) return existing;
    this.ready = false;
    this.hovered = null;
    let window: HudWindow;
    try {
      window = this.deps.createWindow({
        onReady: () => this.onWindowReady(window),
        onHover: (id) => this.onWindowHover(window, id),
        onAction: (id) => this.onWindowAction(window, id),
        onClosed: (crashed) => this.onWindowClosed(window, crashed),
      });
    } catch (error) {
      this.log("could not create the window", error);
      this.failed = true;
      return null;
    }
    this.window = window;
    // Clicks fall through until the pointer is over a button.
    window.setIgnoreMouseEvents(true, { forward: true });
    this.unsubscribeDisplays ??= this.deps.onDisplaysChanged(() =>
      this.onDisplaysChanged()
    );
    return window;
  }

  private onWindowReady(window: HudWindow): void {
    if (window !== this.window || this.stopped) return;
    this.ready = true;
    window.send(HUD_CHANNELS.view, this.view);
    if (this.view.shape === "hidden") return;
    this.place(window, !window.isVisible());
    if (!window.isVisible()) window.showInactive();
  }

  private onWindowHover(window: HudWindow, raw: unknown): void {
    if (window !== this.window) return;
    const id = raw === null ? null : parseHudActionId(raw);
    console.log(`[hud-diag] ${Date.now()} main hover IPC ${String(raw)} -> ${String(id && this.allowed.has(id) ? id : null)}`); // HUD-DIAG
    this.setHovered(id && this.allowed.has(id) ? id : null);
  }

  private onWindowAction(window: HudWindow, raw: unknown): void {
    if (window !== this.window) return;
    const id = parseHudActionId(raw);
    console.log(`[hud-diag] ${Date.now()} main action IPC ${String(raw)}`); // HUD-DIAG
    if (!id || !this.allowed.has(id)) {
      this.log("ignored an action the HUD doesn't offer", raw);
      return;
    }
    // Opening a job brings Collabute forward; the tray has done its job.
    if (this.tray.open && (id.startsWith("open:") || id.startsWith("watch:"))) {
      this.tray.close();
      this.render();
    }
    for (const listener of this.actionListeners) listener(id);
  }

  private onWindowClosed(window: HudWindow, crashed: boolean): void {
    if (window !== this.window) return;
    this.window = null;
    this.ready = false;
    this.hovered = null;
    if (this.stopped) return;
    if (crashed) this.recordCrash();
    // Bring it back if something should be on screen.
    if (!this.failed && this.view.shape !== "hidden") this.render();
  }

  private recordCrash(): void {
    const now = this.now();
    this.crashes = [
      ...this.crashes.filter((at) => now - at < CRASH_WINDOW_MS),
      now,
    ];
    if (this.crashes.length > MAX_CRASHES) {
      this.log("the HUD keeps crashing; turning it off");
      this.failed = true;
    }
  }

  private setHovered(id: string | null): void {
    if (id === this.hovered) return;
    this.hovered = id;
    const window = this.liveWindow();
    if (!window) return;
    console.log(`[hud-diag] ${Date.now()} main setIgnoreMouseEvents(${id === null}) for hover ${String(id)}`); // HUD-DIAG
    if (id === null) window.setIgnoreMouseEvents(true, { forward: true });
    else window.setIgnoreMouseEvents(false);
  }

  /** Puts the window on a display: the pointer's when waking, else its own. */
  private place(window: HudWindow, waking: boolean): void {
    const display = resolveHudDisplay(this.deps.displays(), {
      waking,
      currentId: this.displayId,
      pointer: this.deps.cursor(),
    });
    if (!display) return;
    this.displayId = display.id;
    const bounds = hudWindowBounds(display.workArea);
    window.setBounds(bounds);
    // Moving between displays with different scaling can leave the size
    // scaled by the old factor; setting it again on the new display fixes it.
    if (!sameRect(window.getBounds(), bounds)) window.setBounds(bounds);
  }

  private onDisplaysChanged(): void {
    const window = this.liveWindow();
    if (!window || this.view.shape === "hidden") {
      this.displayId = null;
      return;
    }
    this.place(window, false);
  }

  private scheduleHide(): void {
    const window = this.liveWindow();
    if (!window || this.hideTimer) return;
    this.hideTimer = setTimeout(() => {
      this.hideTimer = null;
      if (this.view.shape !== "hidden") return;
      const current = this.liveWindow();
      if (current?.isVisible()) current.hide();
      this.setHovered(null);
    }, HIDE_DELAY_MS);
    this.hideTimer.unref?.();
  }

  private clearHideTimer(): void {
    if (!this.hideTimer) return;
    clearTimeout(this.hideTimer);
    this.hideTimer = null;
  }

  private startPointerPoll(): void {
    if (this.pointerPoll) return;
    // A button already down (the click that opened the tray) isn't a new press.
    this.pointerWasDown = this.deps.pointerDown() === true;
    this.pointerPoll = setInterval(() => this.pollPointer(), POINTER_POLL_MS);
    this.pointerPoll.unref?.();
  }

  private stopPointerPoll(): void {
    if (!this.pointerPoll) return;
    clearInterval(this.pointerPoll);
    this.pointerPoll = null;
  }

  /** One tick of the open tray's outside-click check. Public for tests. */
  pollPointer(): void {
    const down = this.deps.pointerDown();
    if (down === null) return;
    const pressed = down && !this.pointerWasDown;
    this.pointerWasDown = down;
    if (!pressed) return;
    // Over one of our targets only if the pointer really is on the window:
    // a hover the page never cleared mustn't keep the tray open.
    const window = this.liveWindow();
    const onWindow =
      !!window && rectContains(window.getBounds(), this.deps.cursor());
    if (!onWindow) this.setHovered(null);
    const overTarget = onWindow && this.hovered !== null;
    if (this.tray.pointerPressed(this.now(), overTarget)) this.render();
  }
}

function rectContains(rect: HudRect, point: { x: number; y: number }): boolean {
  return (
    point.x >= rect.x &&
    point.x < rect.x + rect.width &&
    point.y >= rect.y &&
    point.y < rect.y + rect.height
  );
}
