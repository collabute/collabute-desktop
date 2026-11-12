/**
 * The voice HUD on Windows: the same states the Mac notch helper draws
 * (native/CollabuteNotch), in a transparent, click-through Electron window
 * at the top centre of the work area. NotchService drives it on Windows
 * unless COLLABUTE_WINDOWS_HUD=0 turns it off (windows-hud-model.ts).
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
  /** The button was released over an action id. */
  onAction(id: unknown): void;
  /**
   * The primary button went down on the window. It comes from the window's
   * WM_MOUSEACTIVATE, not the page: a window that can't be activated never
   * gets the button-down itself (see onWindowPress).
   */
  onPress(): void;
  /** The window or its renderer is gone. */
  onClosed(crashed: boolean): void;
  /** The page or its preload didn't load; it will never be ready. */
  onFailed(reason: string): void;
}

export interface WindowsHudDeps {
  /** Page and preload are where the build put them. */
  assetsAvailable(): boolean;
  createWindow(events: HudWindowEvents): HudWindow;
  displays(): HudDisplay[];
  cursor(): { x: number; y: number };
  /** Calls back when displays are added, removed or change. Returns an unsubscribe. */
  onDisplaysChanged(listener: () => void): () => void;
  /**
   * The mouse buttons: whether any is down now, and whether one went down
   * since the last read (so a press shorter than a poll isn't missed).
   * Null when they can't be read.
   */
  pointerButtons(): { down: boolean; pressedSinceLastRead: boolean } | null;
  translate: HudTranslate;
  direction(): "ltr" | "rtl";
  now?: () => number;
  log?: (message: string, ...rest: unknown[]) => void;
}

export interface WindowsHudOptions {
  /**
   * The key that ends a Flow turn, shown under the transcript. A function is
   * read on each render, so the hint goes away while that key isn't set up.
   */
  endKey?: string | (() => string | null | undefined);
  /** How long a new page has to say it's ready before that window is dropped. */
  readyTimeoutMs?: number;
  /** The first wait before a new window after one never said it was ready. */
  readyRetryMs?: number;
  /**
   * The tray closes itself once the pointer has been off its rows this long,
   * counted from when it opened or the pointer last moved on or off a row.
   */
  trayAutoCloseMs?: number;
}

/** How long the card has to animate out before the window hides. */
const HIDE_DELAY_MS = 160;
/** How often the open tray checks for a click elsewhere. */
const POINTER_POLL_MS = 30;
/** A page that hasn't said it's ready by now is stuck; its window is dropped. */
const READY_TIMEOUT_MS = 10_000;
/**
 * After a stuck page, callers use their own overlay this long before the HUD
 * tries a new window. Each stall in a row waits 4× longer, up to the cap; a
 * page that loads resets it. A stall (a busy machine, a slow first start) is
 * never a reason to stay off for good, unlike a page that fails to load.
 */
const READY_RETRY_MS = 5_000;
const READY_RETRY_MAX_MS = 120_000;
/**
 * The job tray closes itself once the pointer has been off its rows this
 * long, in case a click elsewhere was missed or the mouse can't be read at
 * all. The count starts when the tray opens and again each time the pointer
 * moves on or off a row; it never closes while the pointer is on a row. Job
 * updates don't restart it.
 */
const TRAY_AUTO_CLOSE_MS = 30_000;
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
  /** The action id a press landed on, until its release. */
  private pressed: string | null = null;
  private window: HudWindow | null = null;
  private ready = false;
  private displayId: number | null = null;
  private hideTimer: ReturnType<typeof setTimeout> | null = null;
  private pointerPoll: ReturnType<typeof setInterval> | null = null;
  private pointerWasDown = false;
  private readyTimer: ReturnType<typeof setTimeout> | null = null;
  private trayTimer: ReturnType<typeof setTimeout> | null = null;
  private unsubscribeDisplays: (() => void) | null = null;
  private crashes: number[] = [];
  private failed = false;
  /** Pages in a row that never said they were ready. */
  private stalls = 0;
  /** Waiting to try a new window after a stuck page; isAvailable() is false. */
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private stopped = false;
  private readonly actionListeners = new Set<(id: string) => void>();

  constructor(
    private readonly deps: WindowsHudDeps,
    private readonly options: WindowsHudOptions = {}
  ) {}

  isAvailable(): boolean {
    return (
      !this.failed &&
      !this.stopped &&
      this.retryTimer === null &&
      this.deps.assetsAvailable()
    );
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
    this.clearReadyTimer();
    this.clearTrayTimer();
    this.clearRetryTimer();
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
    const endKey =
      typeof this.options.endKey === "function"
        ? this.options.endKey()
        : this.options.endKey;
    const view = buildHudView({
      state: this.state,
      jobs: this.jobs,
      trayOpen: this.tray.open,
      steps: this.steps,
      t: this.deps.translate,
      dir: this.deps.direction(),
      ...(endKey ? { endKey } : {}),
    });
    this.view = view;
    this.allowed = hudActionIds(view);
    if (this.hovered && !this.allowed.has(this.hovered)) this.setHovered(null);

    if (this.tray.open) {
      this.startPointerPoll();
      // Armed once when it opens; job updates don't keep it open.
      if (!this.trayTimer) this.armTrayTimer();
    } else {
      this.stopPointerPoll();
      this.clearTrayTimer();
    }

    if (view.shape === "hidden") {
      // Nothing on screen; a window that was never made stays unmade.
      const window = this.liveWindow();
      if (window && this.ready) this.sendView(window);
      this.scheduleHide();
      return;
    }

    if (!this.isAvailable()) return;
    this.clearHideTimer();
    const window = this.ensureWindow();
    if (!window) return;
    if (wasHidden || !window.isVisible()) this.place(window, true);
    if (!this.ready) return; // onReady sends the latest view.
    this.sendView(window);
    if (!window.isVisible()) window.showInactive();
  }

  /**
   * Sends the view with where the pointer really is, window-relative (null
   * when it's off the window). The page hit-tests a new view against that,
   * not a position it saw before the window hid or the pointer moved away
   * unseen, so a stale position can't make the window catch a click.
   */
  private sendView(window: HudWindow): void {
    const bounds = window.getBounds();
    const cursor = this.deps.cursor();
    const pointer =
      this.view.shape !== "hidden" && rectContains(bounds, cursor)
        ? { x: cursor.x - bounds.x, y: cursor.y - bounds.y }
        : null;
    window.send(HUD_CHANNELS.pointer, pointer);
    window.send(HUD_CHANNELS.view, this.view);
  }

  private ensureWindow(): HudWindow | null {
    const existing = this.liveWindow();
    if (existing) return existing;
    this.ready = false;
    this.hovered = null;
    this.pressed = null;
    let window: HudWindow;
    try {
      window = this.deps.createWindow({
        onReady: () => this.onWindowReady(window),
        onHover: (id) => this.onWindowHover(window, id),
        onAction: (id) => this.onWindowAction(window, id),
        onPress: () => this.onWindowPress(window),
        onClosed: (crashed) => this.onWindowClosed(window, crashed),
        onFailed: (reason) => this.onWindowFailed(window, reason),
      });
    } catch (error) {
      this.log("could not create the window", error);
      this.failed = true;
      return null;
    }
    this.window = window;
    // Clicks fall through until the pointer is over a button.
    window.setIgnoreMouseEvents(true, { forward: true });
    this.clearReadyTimer();
    this.readyTimer = setTimeout(() => {
      this.readyTimer = null;
      if (window === this.window && !this.ready) this.onWindowStalled(window);
    }, this.options.readyTimeoutMs ?? READY_TIMEOUT_MS);
    this.readyTimer.unref?.();
    this.unsubscribeDisplays ??= this.deps.onDisplaysChanged(() =>
      this.onDisplaysChanged()
    );
    return window;
  }

  private onWindowReady(window: HudWindow): void {
    if (window !== this.window || this.stopped || this.ready) return;
    this.ready = true;
    this.stalls = 0;
    this.clearReadyTimer();
    if (this.view.shape === "hidden") {
      this.sendView(window);
      return;
    }
    this.place(window, !window.isVisible());
    this.sendView(window);
    if (!window.isVisible()) window.showInactive();
  }

  private onWindowHover(window: HudWindow, raw: unknown): void {
    if (window !== this.window) return;
    const parsed = raw === null ? null : parseHudActionId(raw);
    // The page's hit test used a pointer it saw; trust it only while the
    // real pointer is on the window.
    const onWindow = this.pointerOnWindow(window);
    if (parsed && !onWindow) {
      // The page hit-tested a position the pointer has left. Tell it, so
      // its next real move is reported again.
      window.send(HUD_CHANNELS.pointer, null);
    }
    const id = parsed && onWindow && this.allowed.has(parsed) ? parsed : null;
    this.setHovered(id);
  }

  /**
   * A press on the window. The window is created unfocusable so it never
   * takes focus, and for such a window Chromium answers WM_MOUSEACTIVATE
   * with MA_NOACTIVATEANDEAT: Windows drops the button-down, and the page
   * only ever sees the release. So the press is taken here, from the
   * WM_MOUSEACTIVATE Windows does deliver, and lands on the target main
   * already catches the mouse for. Nothing is activated either way.
   */
  private onWindowPress(window: HudWindow): void {
    if (window !== this.window) return;
    const id =
      this.hovered !== null && this.pointerOnWindow(window)
        ? this.hovered
        : null;
    this.pressed = id;
    if (id) window.send(HUD_CHANNELS.pressed, id);
  }

  private onWindowAction(window: HudWindow, raw: unknown): void {
    if (window !== this.window) return;
    const id = parseHudActionId(raw);
    if (!id || !this.allowed.has(id)) {
      this.log("ignored an action the HUD doesn't offer", raw);
      return;
    }
    // A click is a press and a release on the same target.
    const pressed = this.pressed;
    this.pressed = null;
    if (pressed !== id) {
      this.log(
        `ignored a release on ${id}; the press was on ${String(pressed)}`
      );
      return;
    }
    // Opening a job brings Collabute forward; the tray has done its job.
    if (this.tray.open && (id.startsWith("open:") || id.startsWith("watch:"))) {
      this.tray.close();
      this.render();
    }
    for (const listener of this.actionListeners) listener(id);
  }

  /** The page can't load: drop the window and stay off, so callers fall back. */
  private onWindowFailed(window: HudWindow, reason: string): void {
    if (window !== this.window || this.stopped || this.failed) return;
    this.log(`the page failed to load (${reason}); turning the HUD off`);
    this.failed = true;
    this.dropWindow(window);
  }

  /**
   * The page never said it was ready. Drop the window and let callers use
   * their own overlay for a while, then try a new one: unlike a load
   * failure, this may pass.
   */
  private onWindowStalled(window: HudWindow): void {
    if (window !== this.window || this.stopped || this.failed) return;
    this.stalls += 1;
    const wait = Math.min(
      READY_RETRY_MAX_MS,
      (this.options.readyRetryMs ?? READY_RETRY_MS) * 4 ** (this.stalls - 1)
    );
    this.log(
      `the page never said it was ready; trying a new window in ${Math.round(wait / 1000)} s`
    );
    this.dropWindow(window);
    this.clearRetryTimer();
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      // Bring it back if something should be on screen now.
      if (!this.stopped && !this.failed && this.view.shape !== "hidden") {
        this.render();
      }
    }, wait);
    this.retryTimer.unref?.();
  }

  /** Forgets a window that won't be used again, and everything tied to it. */
  private dropWindow(window: HudWindow): void {
    this.window = null;
    this.ready = false;
    this.hovered = null;
    this.pressed = null;
    this.clearReadyTimer();
    this.clearHideTimer();
    this.stopPointerPoll();
    this.clearTrayTimer();
    this.unsubscribeDisplays?.();
    this.unsubscribeDisplays = null;
    this.displayId = null;
    if (!window.isDestroyed()) window.destroy();
  }

  private clearRetryTimer(): void {
    if (!this.retryTimer) return;
    clearTimeout(this.retryTimer);
    this.retryTimer = null;
  }

  private onWindowClosed(window: HudWindow, crashed: boolean): void {
    if (window !== this.window) return;
    this.window = null;
    this.ready = false;
    this.hovered = null;
    this.pressed = null;
    this.clearReadyTimer();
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

  private pointerOnWindow(window: HudWindow): boolean {
    return (
      window.isVisible() && rectContains(window.getBounds(), this.deps.cursor())
    );
  }

  private setHovered(id: string | null): void {
    if (id === this.hovered) return;
    this.hovered = id;
    // Moving off the pressed target cancels the click.
    if (id !== this.pressed) this.pressed = null;
    // The pointer moved on or off a row: the tray's idle time starts again,
    // so it closes TRAY_AUTO_CLOSE_MS after the pointer leaves its rows.
    if (this.tray.open) this.armTrayTimer();
    const window = this.liveWindow();
    if (!window) return;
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

  private clearReadyTimer(): void {
    if (!this.readyTimer) return;
    clearTimeout(this.readyTimer);
    this.readyTimer = null;
  }

  /** (Re)starts the open tray's auto-close. */
  private armTrayTimer(): void {
    this.clearTrayTimer();
    this.trayTimer = setTimeout(() => {
      this.trayTimer = null;
      if (!this.tray.open) return;
      const window = this.liveWindow();
      if (this.hovered !== null && window && this.pointerOnWindow(window)) {
        this.armTrayTimer();
        return;
      }
      this.tray.close();
      this.render();
    }, this.options.trayAutoCloseMs ?? TRAY_AUTO_CLOSE_MS);
    this.trayTimer.unref?.();
  }

  private clearTrayTimer(): void {
    if (!this.trayTimer) return;
    clearTimeout(this.trayTimer);
    this.trayTimer = null;
  }

  private startPointerPoll(): void {
    if (this.pointerPoll) return;
    // A button already down (the click that opened the tray) isn't a new
    // press, and neither is one from before the tray opened.
    this.pointerWasDown = this.deps.pointerButtons()?.down === true;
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
    const buttons = this.deps.pointerButtons();
    if (buttons === null) return;
    const { down } = buttons;
    const pressed =
      (down && !this.pointerWasDown) || buttons.pressedSinceLastRead;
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
