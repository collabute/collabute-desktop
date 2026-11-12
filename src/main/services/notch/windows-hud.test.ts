import { afterEach, describe, expect, test } from "bun:test";
import {
  HUD_CHANNELS,
  HUD_WINDOW_HEIGHT,
  HUD_WINDOW_WIDTH,
  type HudRect,
  type HudView,
} from "../../../shared/windows-hud";
import {
  WindowsHud,
  type HudWindow,
  type HudWindowEvents,
  type WindowsHudDeps,
  type WindowsHudOptions,
} from "./windows-hud";
import type { HudDisplay } from "./windows-hud-model";

class FakeWindow implements HudWindow {
  destroyed = false;
  visible = false;
  bounds: HudRect = {
    x: 0,
    y: 0,
    width: HUD_WINDOW_WIDTH,
    height: HUD_WINDOW_HEIGHT,
  };
  ignoring: { ignore: boolean; forward?: boolean }[] = [];
  sent: { channel: string; payload: unknown }[] = [];
  shows = 0;
  /** Mimics Electron scaling the size when a window crosses to another DPI. */
  scaleNextSetBy = 1;

  constructor(readonly events: HudWindowEvents) {}

  isDestroyed = () => this.destroyed;
  isVisible = () => this.visible;
  showInactive = () => {
    this.visible = true;
    this.shows += 1;
  };
  hide = () => {
    this.visible = false;
  };
  destroy = () => {
    this.destroyed = true;
    this.events.onClosed(false);
  };
  getBounds = () => ({ ...this.bounds });
  setBounds = (bounds: HudRect) => {
    const scale = this.scaleNextSetBy;
    this.scaleNextSetBy = 1;
    this.bounds = {
      ...bounds,
      width: Math.round(bounds.width * scale),
      height: Math.round(bounds.height * scale),
    };
  };
  setIgnoreMouseEvents = (ignore: boolean, options?: { forward: boolean }) => {
    this.ignoring.push({ ignore, forward: options?.forward });
  };
  send = (channel: string, payload: unknown) => {
    this.sent.push({ channel, payload });
  };

  lastView(): HudView | undefined {
    const views = this.sent.filter((m) => m.channel === HUD_CHANNELS.view);
    return views.at(-1)?.payload as HudView | undefined;
  }

  /** What the page was last told about the pointer. */
  lastPointer(): unknown {
    return this.sent.filter((m) => m.channel === HUD_CHANNELS.pointer).at(-1)
      ?.payload;
  }

  /** A full click as Windows delivers it: hover, the press main sees, the page's release. */
  click(id: string) {
    this.events.onHover(id);
    this.events.onPress();
    this.events.onAction(id);
  }
}

/** A point on the HUD window on the primary display (726–1194 × 0–416). */
const ON_WINDOW = { x: 900, y: 60 };

const primary: HudDisplay = {
  id: 1,
  bounds: { x: 0, y: 0, width: 1920, height: 1080 },
  workArea: { x: 0, y: 0, width: 1920, height: 1040 },
  scaleFactor: 1,
};
const second: HudDisplay = {
  id: 2,
  bounds: { x: 1920, y: 0, width: 2560, height: 1440 },
  workArea: { x: 1920, y: 40, width: 2560, height: 1400 },
  scaleFactor: 1.5,
};

function setup(
  overrides: Partial<WindowsHudDeps> = {},
  options: WindowsHudOptions = {}
) {
  const windows: FakeWindow[] = [];
  let displays = [primary, second];
  let cursor = { x: 100, y: 100 };
  let pointerDown: boolean | null = false;
  let pressedSince = false;
  let now = 0;
  const displayListeners = new Set<() => void>();
  const deps: WindowsHudDeps = {
    assetsAvailable: () => true,
    createWindow: (events) => {
      const window = new FakeWindow(events);
      windows.push(window);
      return window;
    },
    displays: () => displays,
    cursor: () => cursor,
    onDisplaysChanged: (listener) => {
      displayListeners.add(listener);
      return () => displayListeners.delete(listener);
    },
    pointerButtons: () => {
      if (pointerDown === null) return null;
      const pressedSinceLastRead = pressedSince;
      pressedSince = false;
      return { down: pointerDown, pressedSinceLastRead };
    },
    translate: (source) => source,
    direction: () => "ltr",
    now: () => now,
    log: () => {},
    ...overrides,
  };
  const hud = new WindowsHud(deps, options);
  const actions: string[] = [];
  hud.onAction((id) => actions.push(id));
  return {
    hud,
    windows,
    actions,
    window: () => windows.at(-1) as FakeWindow,
    ready: () => windows.at(-1)?.events.onReady(),
    setCursor: (point: { x: number; y: number }) => (cursor = point),
    setDisplays: (next: HudDisplay[]) => {
      displays = next;
      for (const listener of displayListeners) listener();
    },
    setPointerDown: (down: boolean | null) => (pointerDown = down),
    /** A press and release that both fell between two polls. */
    quickPress: () => (pressedSince = true),
    advance: (ms: number) => (now += ms),
    displayListeners,
  };
}

const huds: WindowsHud[] = [];
afterEach(() => {
  for (const hud of huds.splice(0)) hud.stop();
});

function track<T extends { hud: WindowsHud }>(value: T): T {
  huds.push(value.hud);
  return value;
}

const tick = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("WindowsHud window", () => {
  test("makes no window while idle, even with jobs", () => {
    const t = track(setup());
    t.hud.setState({ kind: "idle" });
    t.hud.setJobs({
      running: 1,
      progress: 0.2,
      items: [{ id: "a", title: "A", status: "running" }],
    });
    t.hud.setLevel(0.5);
    expect(t.windows).toHaveLength(0);
  });

  test("shows inactive, never focused, once the page is ready", () => {
    const t = track(setup());
    t.hud.setState({ kind: "dictating" });
    expect(t.windows).toHaveLength(1);
    expect(t.window().visible).toBe(false);
    t.ready();
    expect(t.window().visible).toBe(true);
    expect(t.window().shows).toBe(1);
    expect(t.window().lastView()?.shape).toBe("capsule");
    // Clicks fall through from the start.
    expect(t.window().ignoring[0]).toEqual({ ignore: true, forward: true });
  });

  test("updates go to the same window; idle hides it after the exit animation", async () => {
    const t = track(setup());
    t.hud.setState({ kind: "dictating" });
    t.ready();
    t.hud.setState({ kind: "dictating", caption: "hello" });
    expect(t.window().lastView()?.shape).toBe("caption");
    t.hud.setState({ kind: "idle" });
    expect(t.window().lastView()?.shape).toBe("hidden");
    expect(t.window().visible).toBe(true);
    await tick(220);
    expect(t.window().visible).toBe(false);
    expect(t.windows).toHaveLength(1);
  });

  test("a state that comes back before the hide keeps the window up", async () => {
    const t = track(setup());
    t.hud.setState({ kind: "dictating" });
    t.ready();
    t.hud.setState({ kind: "idle" });
    t.hud.setState({ kind: "agentListening" });
    await tick(220);
    expect(t.window().visible).toBe(true);
  });

  test("Flow's listening card shows the key that ends a turn, while it works", () => {
    let endKey: string | null = "Ctrl+Alt+Space";
    const t = track(setup({}, { endKey: () => endKey }));
    t.hud.setState({ kind: "agentListening" });
    t.ready();
    expect(t.window().lastView()?.listening?.hint).toEqual({
      key: "Ctrl+Alt+Space",
      label: "end",
    });
    // The chord stopped working: no hint naming it.
    endKey = null;
    t.hud.setState({ kind: "agentListening", transcript: "hi" });
    expect(t.window().lastView()?.listening?.hint).toBeUndefined();
  });

  test("levels only reach a visible HUD, clamped", () => {
    const t = track(setup());
    t.hud.setState({ kind: "dictating" });
    t.hud.setLevel(0.3); // not ready yet
    t.ready();
    t.hud.setLevel(2);
    const levels = t
      .window()
      .sent.filter((m) => m.channel === HUD_CHANNELS.level);
    expect(levels.map((m) => m.payload)).toEqual([1]);
  });

  test("does nothing without its page and preload", () => {
    const t = track(setup({ assetsAvailable: () => false }));
    expect(t.hud.isAvailable()).toBe(false);
    t.hud.setState({ kind: "dictating" });
    expect(t.windows).toHaveLength(0);
  });
});

describe("WindowsHud placement", () => {
  test("wakes on the display under the pointer, centred, at the top of its work area", () => {
    const t = track(setup());
    t.setCursor({ x: 3000, y: 500 });
    t.hud.setState({ kind: "notice", title: "Hi" });
    t.ready();
    expect(t.window().bounds).toEqual({
      x: 1920 + (2560 - HUD_WINDOW_WIDTH) / 2,
      y: 40,
      width: HUD_WINDOW_WIDTH,
      height: HUD_WINDOW_HEIGHT,
    });
  });

  test("stays on its display while shown, moves on the next wake", async () => {
    const t = track(setup());
    t.hud.setState({ kind: "dictating" });
    t.ready();
    expect(t.window().bounds.x).toBe((1920 - HUD_WINDOW_WIDTH) / 2);
    t.setCursor({ x: 3000, y: 500 });
    t.hud.setState({ kind: "dictating", caption: "more" });
    expect(t.window().bounds.x).toBe((1920 - HUD_WINDOW_WIDTH) / 2);
    t.hud.setState({ kind: "idle" });
    await tick(220);
    t.hud.setState({ kind: "dictating" });
    expect(t.window().bounds.x).toBe(1920 + (2560 - HUD_WINDOW_WIDTH) / 2);
  });

  test("re-sets bounds a size crossing DPI got wrong", () => {
    const t = track(setup());
    t.setCursor({ x: 3000, y: 500 });
    t.hud.setState({ kind: "dictating" });
    // The first window was placed on creation; scale the next placement.
    t.hud.setState({ kind: "idle" });
    t.window().visible = false;
    t.window().scaleNextSetBy = 1.5;
    t.hud.setState({ kind: "dictating" });
    expect(t.window().bounds.width).toBe(HUD_WINDOW_WIDTH);
    expect(t.window().bounds.height).toBe(HUD_WINDOW_HEIGHT);
  });

  test("follows a display change, and moves off a display that went away", () => {
    const t = track(setup());
    t.setCursor({ x: 3000, y: 500 });
    t.hud.setState({ kind: "dictating" });
    t.ready();
    const moved = { ...second, workArea: { ...second.workArea, y: 0 } };
    t.setDisplays([primary, moved]);
    expect(t.window().bounds.y).toBe(0);
    t.setCursor({ x: 10, y: 10 });
    t.setDisplays([primary]);
    expect(t.window().bounds.x).toBe((1920 - HUD_WINDOW_WIDTH) / 2);
  });

  test("stops listening to displays when stopped", () => {
    const t = setup();
    t.hud.setState({ kind: "dictating" });
    expect(t.displayListeners.size).toBe(1);
    t.hud.stop();
    expect(t.displayListeners.size).toBe(0);
    expect(t.window().destroyed).toBe(true);
  });
});

describe("WindowsHud input", () => {
  const speaking = {
    kind: "speaking" as const,
    title: "Send it?",
    actions: [
      { id: "stop", label: "Stop" },
      { id: "confirm", label: "Send", style: "primary" as const },
    ],
  };

  test("catches clicks only while the pointer is over an offered target", () => {
    const t = track(setup());
    t.setCursor(ON_WINDOW);
    t.hud.setState(speaking);
    t.ready();
    const window = t.window();
    window.events.onHover("confirm");
    expect(window.ignoring.at(-1)).toEqual({
      ignore: false,
      forward: undefined,
    });
    expect(t.hud.hoveredAction()).toBe("confirm");
    window.events.onHover(null);
    expect(window.ignoring.at(-1)).toEqual({ ignore: true, forward: true });
    // Not offered: stays click-through.
    window.events.onHover("approve:x");
    expect(t.hud.hoveredAction()).toBeNull();
    expect(window.ignoring.at(-1)).toEqual({ ignore: true, forward: true });
  });

  test("passes on offered action ids and drops everything else", () => {
    const t = track(setup());
    t.setCursor(ON_WINDOW);
    t.hud.setState(speaking);
    t.ready();
    const { events } = t.window();
    t.window().click("confirm");
    t.window().click("stop");
    t.window().click("delete-everything");
    events.onPress();
    events.onAction(42);
    events.onAction({ id: "confirm" });
    events.onAction("");
    expect(t.actions).toEqual(["confirm", "stop"]);
  });

  test("ids from an earlier state are refused", () => {
    const t = track(setup());
    t.setCursor(ON_WINDOW);
    t.hud.setState(speaking);
    t.ready();
    t.window().events.onHover("confirm");
    t.window().events.onPress();
    t.hud.setState({ kind: "notice", title: "Sent" });
    t.window().events.onAction("confirm");
    expect(t.actions).toEqual([]);
  });

  test("a hovered button that goes away makes the window click-through again", () => {
    const t = track(setup());
    t.setCursor(ON_WINDOW);
    t.hud.setState(speaking);
    t.ready();
    t.window().events.onHover("confirm");
    t.hud.setState({ kind: "working", status: "Sending" });
    expect(t.hud.hoveredAction()).toBeNull();
    expect(t.window().ignoring.at(-1)).toEqual({ ignore: true, forward: true });
  });

  test("events from a window that was replaced are ignored", () => {
    const t = track(setup());
    t.setCursor(ON_WINDOW);
    t.hud.setState(speaking);
    t.ready();
    const old = t.window();
    old.destroy();
    expect(t.windows).toHaveLength(2);
    old.click("confirm");
    expect(t.actions).toEqual([]);
  });

  test("a click is a press and a release on the same target; the press comes from main", () => {
    const t = track(setup());
    t.setCursor(ON_WINDOW);
    t.hud.setState(speaking);
    t.ready();
    const window = t.window();
    // Windows drops the button-down, so the page only ever reports the
    // release. A release with no press isn't a click.
    window.events.onHover("confirm");
    window.events.onAction("confirm");
    expect(t.actions).toEqual([]);
    // The press main sees lands on the hovered target, and the page is told.
    window.events.onPress();
    expect(
      window.sent.filter((m) => m.channel === HUD_CHANNELS.pressed).at(-1)
        ?.payload
    ).toBe("confirm");
    window.events.onAction("confirm");
    expect(t.actions).toEqual(["confirm"]);
    // One press, one click.
    window.events.onAction("confirm");
    expect(t.actions).toEqual(["confirm"]);
    // Pressed on one button, released on another: nothing.
    window.events.onPress();
    window.events.onHover("stop");
    window.events.onAction("stop");
    expect(t.actions).toEqual(["confirm"]);
    // A press while nothing is hovered (it fell through) doesn't arm a click.
    window.events.onHover(null);
    window.events.onPress();
    window.events.onHover("stop");
    window.events.onAction("stop");
    expect(t.actions).toEqual(["confirm"]);
  });

  test("a hover from a position the pointer has left is refused, and the page is told", () => {
    const t = track(setup());
    t.setCursor(ON_WINDOW);
    t.hud.setState(speaking);
    t.ready();
    const window = t.window();
    // The page hit-tested an old position; the real pointer is off the window.
    t.setCursor({ x: 100, y: 900 });
    window.events.onHover("confirm");
    expect(t.hud.hoveredAction()).toBeNull();
    expect(window.ignoring.at(-1)).toEqual({ ignore: true, forward: true });
    expect(window.lastPointer()).toBeNull();
    // And a press there can't turn into a click.
    window.events.onPress();
    window.events.onAction("confirm");
    expect(t.actions).toEqual([]);
  });

  test("every view carries where the pointer really is, so a hidden-then-shown HUD never hit-tests a stale spot", async () => {
    const t = track(setup());
    t.setCursor(ON_WINDOW);
    t.hud.setState(speaking);
    t.ready();
    const window = t.window();
    const bounds = window.getBounds();
    expect(window.lastPointer()).toEqual({
      x: ON_WINDOW.x - bounds.x,
      y: ON_WINDOW.y - bounds.y,
    });
    // The pointer channel goes out right before the view it belongs to.
    const channels = window.sent.map((m) => m.channel);
    expect(channels.lastIndexOf(HUD_CHANNELS.pointer)).toBe(
      channels.lastIndexOf(HUD_CHANNELS.view) - 1
    );
    // Click Stop; the HUD hides; the pointer moves off while it's hidden.
    window.events.onHover("stop");
    t.hud.setState({ kind: "idle" });
    await tick(220);
    expect(window.lastPointer()).toBeNull();
    t.setCursor({ x: 100, y: 900 });
    t.hud.setState(speaking);
    expect(window.lastPointer()).toBeNull();
    // Back on the window's transparent margin: the page gets that spot.
    t.setCursor({ x: bounds.x + 4, y: 300 });
    t.hud.setState({ ...speaking, title: "Send it now?" });
    expect(window.lastPointer()).toEqual({ x: 4, y: 300 });
  });

  test("turns itself off when the page keeps crashing", () => {
    const t = track(setup());
    t.hud.setState(speaking);
    for (let i = 0; i < 4; i += 1) {
      t.window().destroyed = true;
      t.window().events.onClosed(true);
    }
    expect(t.hud.isAvailable()).toBe(false);
  });
});

describe("WindowsHud page that doesn't load", () => {
  test("a load or preload failure destroys the window and turns the HUD off", () => {
    const t = track(setup());
    t.hud.setState({ kind: "dictating" });
    const window = t.window();
    expect(t.hud.isAvailable()).toBe(true);
    window.events.onFailed("ERR_FILE_NOT_FOUND (-6)");
    expect(t.hud.isAvailable()).toBe(false);
    expect(window.destroyed).toBe(true);
    // No new window, so callers fall back to their own overlay.
    t.hud.setState({ kind: "notice", title: "Hi" });
    expect(t.windows).toHaveLength(1);
    expect(t.hud.isAvailable()).toBe(false);
  });

  test("a load failure unsubscribes from display changes", () => {
    const t = track(setup());
    t.hud.setState({ kind: "dictating" });
    expect(t.displayListeners.size).toBe(1);
    t.window().events.onFailed("ERR_FILE_NOT_FOUND (-6)");
    expect(t.displayListeners.size).toBe(0);
  });

  test("a page that never says it's ready is dropped, then retried", async () => {
    const t = track(setup({}, { readyTimeoutMs: 30, readyRetryMs: 60 }));
    t.hud.setState({ kind: "dictating" });
    expect(t.hud.isAvailable()).toBe(true);
    await tick(45);
    // Off for now, so callers use their overlay; the display listener goes.
    expect(t.hud.isAvailable()).toBe(false);
    expect(t.window().destroyed).toBe(true);
    expect(t.displayListeners.size).toBe(0);
    // Not for good: after the wait a new window is made for what's on screen.
    await tick(60);
    expect(t.hud.isAvailable()).toBe(true);
    expect(t.windows).toHaveLength(2);
    expect(t.displayListeners.size).toBe(1);
    t.ready();
    expect(t.window().visible).toBe(true);
    expect(t.window().lastView()?.shape).toBe("capsule");
  });

  test("each stall in a row waits longer; a page that loads resets it", async () => {
    const logs: string[] = [];
    const t = track(
      setup(
        { log: (message) => logs.push(message) },
        { readyTimeoutMs: 60, readyRetryMs: 20 }
      )
    );
    t.hud.setState({ kind: "dictating" });
    await tick(70); // 60: stall 1, a new window at 80
    expect(t.hud.isAvailable()).toBe(false);
    await tick(30); // 100
    expect(t.windows).toHaveLength(2);
    await tick(60); // 140: stall 2, now 4× longer: a new window at 220
    expect(t.hud.isAvailable()).toBe(false);
    await tick(40); // 200
    expect(t.hud.isAvailable()).toBe(false);
    expect(t.windows).toHaveLength(2);
    await tick(40); // 240
    expect(t.windows).toHaveLength(3);
    expect(t.hud.isAvailable()).toBe(true);
    t.ready();
    // That page loaded, so the next stall waits the first delay again.
    t.window().destroyed = true;
    t.window().events.onClosed(true);
    expect(t.windows).toHaveLength(4);
    await tick(70); // 310: stall, a new window at 330 (not 560)
    expect(t.hud.isAvailable()).toBe(false);
    await tick(40); // 350
    expect(t.windows).toHaveLength(5);
    expect(
      logs.filter((line) => /trying a new window/.test(line))
    ).toHaveLength(3);
  });

  test("a retry with nothing to show makes no window", async () => {
    const t = track(setup({}, { readyTimeoutMs: 20, readyRetryMs: 20 }));
    t.hud.setState({ kind: "dictating" });
    await tick(30);
    t.hud.setState({ kind: "idle" });
    await tick(40);
    expect(t.hud.isAvailable()).toBe(true);
    expect(t.windows).toHaveLength(1);
  });

  test("a page that is ready in time stays on", async () => {
    const t = track(setup({}, { readyTimeoutMs: 30 }));
    t.hud.setState({ kind: "dictating" });
    t.ready();
    await tick(60);
    expect(t.hud.isAvailable()).toBe(true);
    expect(t.window().destroyed).toBe(false);
    // A failure after that (a reload that fails) still turns it off.
    t.window().events.onFailed("ERR_FAILED (-2)");
    expect(t.hud.isAvailable()).toBe(false);
    expect(t.window().destroyed).toBe(true);
  });
});

describe("WindowsHud job tray", () => {
  const message = {
    running: 1,
    progress: 0.3,
    items: [
      { id: "a", title: "Ask", status: "needs_you" as const },
      { id: "b", title: "Browse", status: "running" as const },
    ],
  };

  test("opens from toggleJobs over an idle HUD and closes on the next toggle", () => {
    const t = track(setup());
    t.hud.setJobs(message);
    expect(t.hud.toggleJobs()).toBe(true);
    t.ready();
    expect(t.window().lastView()?.tray?.rows).toHaveLength(2);
    expect(t.window().visible).toBe(true);
    expect(t.hud.toggleJobs()).toBe(false);
    expect(t.window().lastView()?.shape).toBe("hidden");
  });

  test("doesn't open without jobs or over a busy HUD", () => {
    const t = track(setup());
    expect(t.hud.toggleJobs()).toBe(false);
    t.hud.setJobs(message);
    t.hud.setState({ kind: "dictating" });
    expect(t.hud.toggleJobs()).toBe(false);
  });

  test("a click anywhere else closes it", () => {
    const t = track(setup());
    t.hud.setJobs(message);
    t.hud.toggleJobs();
    t.ready();
    t.setPointerDown(true);
    t.hud.pollPointer();
    expect(t.hud.isTrayOpen()).toBe(false);
    expect(t.window().lastView()?.shape).toBe("hidden");
  });

  test("a click on its own rows doesn't, and the row's action comes through", () => {
    const t = track(setup());
    t.hud.setJobs(message);
    t.hud.toggleJobs();
    t.ready();
    // On the window, over a row button.
    t.setCursor(ON_WINDOW);
    t.window().events.onHover("approve:a");
    t.window().events.onPress();
    t.setPointerDown(true);
    t.hud.pollPointer();
    expect(t.hud.isTrayOpen()).toBe(true);
    t.window().events.onAction("approve:a");
    expect(t.actions).toEqual(["approve:a"]);
    // Opening a job closes the tray.
    t.window().click("open:b");
    expect(t.hud.isTrayOpen()).toBe(false);
    expect(t.actions).toEqual(["approve:a", "open:b"]);
  });

  test("a hover the page never cleared doesn't hold the tray open once the pointer has left", () => {
    const t = track(setup());
    t.hud.setJobs(message);
    t.hud.toggleJobs();
    t.ready();
    t.setCursor(ON_WINDOW);
    t.window().events.onHover("approve:a");
    t.setCursor({ x: 100, y: 900 });
    t.setPointerDown(true);
    t.hud.pollPointer();
    expect(t.hud.isTrayOpen()).toBe(false);
    expect(t.hud.hoveredAction()).toBeNull();
    expect(t.window().ignoring.at(-1)).toEqual({ ignore: true, forward: true });
  });

  test("a button held down as it opens isn't a click; releasing and pressing is", () => {
    const t = track(setup());
    t.hud.setJobs(message);
    t.setPointerDown(true);
    t.hud.toggleJobs();
    t.hud.pollPointer();
    expect(t.hud.isTrayOpen()).toBe(true);
    t.setPointerDown(false);
    t.hud.pollPointer();
    t.setPointerDown(true);
    t.hud.pollPointer();
    expect(t.hud.isTrayOpen()).toBe(false);
  });

  test("the toggle right after the closing click doesn't reopen it", () => {
    const t = track(setup());
    t.hud.setJobs(message);
    t.hud.toggleJobs();
    t.setPointerDown(true);
    t.hud.pollPointer();
    t.advance(150);
    expect(t.hud.toggleJobs()).toBe(false);
    t.advance(1000);
    expect(t.hud.toggleJobs()).toBe(true);
  });

  test("closes when a voice state takes over or the jobs run out", () => {
    const t = track(setup());
    t.hud.setJobs(message);
    t.hud.toggleJobs();
    t.hud.setState({ kind: "dictating" });
    expect(t.hud.isTrayOpen()).toBe(false);
    t.hud.setState({ kind: "idle" });
    t.hud.toggleJobs();
    t.hud.setJobs({ running: 0, progress: 0, items: [] });
    expect(t.hud.isTrayOpen()).toBe(false);
  });

  test("an unreadable mouse leaves the tray to its auto-close", async () => {
    const t = track(setup({}, { trayAutoCloseMs: 40 }));
    t.hud.setJobs(message);
    t.hud.toggleJobs();
    t.ready();
    t.setPointerDown(null);
    t.hud.pollPointer();
    expect(t.hud.isTrayOpen()).toBe(true);
    await tick(80);
    expect(t.hud.isTrayOpen()).toBe(false);
    expect(t.window().lastView()?.shape).toBe("hidden");
  });

  test("a press shorter than a poll still closes it", () => {
    const t = track(setup());
    t.hud.setJobs(message);
    t.hud.toggleJobs();
    t.ready();
    // Down and up again between two polls: only the "pressed since" bit saw it.
    t.quickPress();
    t.hud.pollPointer();
    expect(t.hud.isTrayOpen()).toBe(false);
  });

  test("a press from before the tray opened isn't a click elsewhere", () => {
    const t = track(setup());
    t.hud.setJobs(message);
    t.quickPress(); // the click that opened it
    t.hud.toggleJobs();
    t.hud.pollPointer();
    expect(t.hud.isTrayOpen()).toBe(true);
  });

  test("job updates don't hold off the auto-close", async () => {
    const t = track(setup({}, { trayAutoCloseMs: 60 }));
    t.hud.setJobs(message);
    t.hud.toggleJobs();
    t.ready();
    for (let i = 0; i < 6; i += 1) {
      await tick(20);
      t.hud.setJobs({ ...message, progress: 0.3 + i / 100 });
    }
    expect(t.hud.isTrayOpen()).toBe(false);
  });

  test("the auto-close counts from when the pointer left the rows", async () => {
    const t = track(setup({}, { trayAutoCloseMs: 60 }));
    t.hud.setJobs(message);
    t.hud.toggleJobs();
    t.ready();
    t.setCursor(ON_WINDOW);
    t.window().events.onHover("approve:a");
    await tick(40);
    // Off the rows with 20 ms left on the opening count: a full count starts.
    t.window().events.onHover(null);
    await tick(35);
    expect(t.hud.isTrayOpen()).toBe(true);
    await tick(45);
    expect(t.hud.isTrayOpen()).toBe(false);
  });

  test("the auto-close waits while the pointer is on a row", async () => {
    const t = track(setup({}, { trayAutoCloseMs: 40 }));
    t.hud.setJobs(message);
    t.hud.toggleJobs();
    t.ready();
    t.setCursor(ON_WINDOW);
    t.window().events.onHover("approve:a");
    await tick(70);
    expect(t.hud.isTrayOpen()).toBe(true);
    t.window().events.onHover(null);
    await tick(70);
    expect(t.hud.isTrayOpen()).toBe(false);
  });
});
