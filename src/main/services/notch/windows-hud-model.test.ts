import { describe, expect, test } from "bun:test";
import type { NotchHudState } from "../../../shared/types/notch";
import {
  HUD_TOP_GAP,
  HUD_WINDOW_HEIGHT,
  HUD_WINDOW_WIDTH,
  hudActionIds,
} from "../../../shared/windows-hud";
import type { NotchJobsMessage } from "../voice/agent-jobs-service";
import {
  buildHudView,
  cleanCaption,
  displayAt,
  HudStepTracker,
  HudTrayController,
  hudWindowBounds,
  isWindowsHudEnabled,
  resolveHudDisplay,
  type HudDisplay,
  type HudViewInput,
} from "./windows-hud-model";

/** Marks every phrase so tests can see it went through t(). */
const t: HudViewInput["t"] = (source, values) =>
  `«${source.replace(/\{(\w+)\}/g, (_m, name: string) => String(values?.[name] ?? ""))}»`;

function view(
  state: NotchHudState,
  extra: Partial<HudViewInput> = {}
): ReturnType<typeof buildHudView> {
  return buildHudView({
    state,
    jobs: null,
    trayOpen: false,
    steps: { done: [] },
    t,
    dir: "ltr",
    ...extra,
  });
}

const jobs = (count: number, running = count): NotchJobsMessage => ({
  running,
  progress: 0.5,
  items: Array.from({ length: count }, (_, index) => ({
    id: `j${index}`,
    title: `Job ${index}`,
    status: "running" as const,
  })),
});

describe("isWindowsHudEnabled", () => {
  test("on by default on Windows", () => {
    expect(isWindowsHudEnabled("win32", {})).toBe(true);
    expect(isWindowsHudEnabled("win32", { COLLABUTE_WINDOWS_HUD: "1" })).toBe(
      true
    );
    expect(isWindowsHudEnabled("win32", { COLLABUTE_WINDOWS_HUD: "" })).toBe(
      true
    );
  });

  test("an explicit off switch turns it off", () => {
    for (const value of ["0", "false", "off", "no", "FALSE", " 0 "]) {
      expect(
        isWindowsHudEnabled("win32", { COLLABUTE_WINDOWS_HUD: value })
      ).toBe(false);
    }
  });

  test("never on macOS or Linux, whatever the switch says", () => {
    for (const platform of ["darwin", "linux"]) {
      expect(isWindowsHudEnabled(platform, {})).toBe(false);
      expect(
        isWindowsHudEnabled(platform, { COLLABUTE_WINDOWS_HUD: "1" })
      ).toBe(false);
    }
  });
});

describe("buildHudView: layout", () => {
  test("idle shows nothing, even with jobs running", () => {
    expect(view({ kind: "idle" }).shape).toBe("hidden");
    expect(view({ kind: "idle" }, { jobs: jobs(2) }).shape).toBe("hidden");
  });

  test("dictating without a caption is the 116px capsule with only the mic", () => {
    const capsule = view({ kind: "dictating" });
    expect(capsule).toMatchObject({
      shape: "capsule",
      width: 116,
      icon: "mic",
      glow: "dictation",
    });
    expect(capsule.caption).toBeUndefined();
    expect(capsule.spinner).toBeUndefined();
    expect(hudActionIds(capsule).size).toBe(0);
  });

  test("finishing without a caption dims the mic and nothing else", () => {
    expect(view({ kind: "finishing" })).toMatchObject({
      shape: "capsule",
      width: 116,
      iconDim: true,
      glow: "off",
    });
  });

  test("a caption makes it 360px wide, one line", () => {
    expect(view({ kind: "dictating", caption: "hello there" })).toMatchObject({
      shape: "caption",
      width: 360,
      caption: { text: "hello there", dim: false },
    });
    expect(view({ kind: "finishing", caption: "…the end" })).toMatchObject({
      shape: "caption",
      spinner: true,
      caption: { text: "the end", dim: true },
    });
  });

  test("every agent state is a 420px card", () => {
    const states: NotchHudState[] = [
      { kind: "agentListening" },
      { kind: "working", status: "Reading" },
      { kind: "speaking", title: "Hi" },
      { kind: "notice", title: "Done", tone: "success" },
    ];
    for (const state of states) {
      expect(view(state)).toMatchObject({ shape: "card", width: 420 });
    }
    expect(
      view({ kind: "idle" }, { jobs: jobs(1), trayOpen: true })
    ).toMatchObject({
      shape: "card",
      width: 420,
    });
  });

  test("carries the text direction", () => {
    expect(view({ kind: "notice", title: "x" }, { dir: "rtl" }).dir).toBe(
      "rtl"
    );
    expect(view({ kind: "idle" }, { dir: "rtl" }).dir).toBe("rtl");
  });
});

describe("buildHudView: content", () => {
  test("listening shows a translated placeholder until words arrive", () => {
    expect(view({ kind: "agentListening" }).listening).toEqual({
      text: "«Listening…»",
      placeholder: true,
      status: "«Say what you need»",
    });
    expect(
      view({ kind: "agentListening", transcript: " book a room " }).listening
    ).toEqual({
      text: "book a room",
      placeholder: false,
      status: "«Listening»",
    });
  });

  test("the end-key hint only shows when given", () => {
    expect(
      view({ kind: "agentListening" }, { endKey: "Ctrl" }).listening?.hint
    ).toEqual({
      key: "Ctrl",
      label: "«end»",
    });
  });

  test("working shows the request, done steps and the current one, and Stop when offered", () => {
    const working = view(
      {
        kind: "working",
        status: "Sending",
        actions: [{ id: "stop", label: "Stop" }],
      },
      { steps: { request: "email Sam", done: ["Drafting"] } }
    );
    expect(working.working).toEqual({
      request: "email Sam",
      done: ["Drafting"],
      current: "Sending",
    });
    expect(working.stop).toMatchObject({
      id: "stop",
      icon: "stop",
      ariaLabel: "«Stop»",
    });
    expect([...hudActionIds(working)]).toEqual(["stop"]);
    expect(view({ kind: "working" }).working?.current).toBe("«Working…»");
    expect(view({ kind: "working" }).stop).toBeUndefined();
  });

  test("speaking puts Stop in the corner and the other buttons primary last", () => {
    const speaking = view({
      kind: "speaking",
      title: "Send it?",
      detail: "To Sam",
      actions: [
        { id: "confirm", label: "Send", style: "primary" },
        { id: "stop", label: "Stop" },
        { id: "cancel", label: "Cancel", style: "secondary" },
      ],
    });
    expect(speaking.icon).toBe("orb-speaking");
    expect(speaking.answer).toEqual({
      title: "Send it?",
      detail: "To Sam",
      buttons: [
        { id: "cancel", label: "Cancel", primary: false },
        { id: "confirm", label: "Send", primary: true },
      ],
    });
    expect(hudActionIds(speaking)).toEqual(
      new Set(["stop", "cancel", "confirm"])
    );
  });

  test("notices pick their icon from the tone and never offer Stop", () => {
    expect(view({ kind: "notice", title: "a" }).icon).toBe("notice-info");
    expect(view({ kind: "notice", title: "a", tone: "success" }).icon).toBe(
      "notice-success"
    );
    expect(view({ kind: "notice", title: "a", tone: "error" }).icon).toBe(
      "notice-error"
    );
    const notice = view({
      kind: "notice",
      title: "a",
      actions: [
        { id: "stop", label: "Stop" },
        { id: "open", label: "Open" },
      ],
    });
    expect(notice.stop).toBeUndefined();
    expect(hudActionIds(notice)).toEqual(new Set(["open"]));
  });

  test("the tray lists four jobs, their actions, and how many more there are", () => {
    const message: NotchJobsMessage = {
      running: 2,
      progress: 0.4,
      items: [
        { id: "a", title: "Ask", status: "needs_you", detail: "Send?" },
        {
          id: "b",
          title: "Browse",
          status: "running",
          watchable: true,
          progress: 0.6,
        },
        { id: "c", title: "Queue", status: "queued" },
        { id: "d", title: "Done", status: "done" },
        { id: "e", title: "Failed", status: "failed" },
        { id: "f", title: "Cancelled", status: "cancelled" },
      ],
    };
    const tray = view({ kind: "idle" }, { jobs: message, trayOpen: true });
    expect(tray.heading).toBe("«Jobs»");
    expect(tray.headingNote).toBe("«2 running»");
    expect(tray.tray?.more).toBe("«2 more in Collabute»");
    const rows = tray.tray?.rows ?? [];
    expect(rows.map((row) => row.id)).toEqual([
      "open:a",
      "open:b",
      "open:c",
      "open:d",
    ]);
    expect(rows[0].buttons.map((b) => [b.id, b.primary])).toEqual([
      ["deny:a", false],
      ["approve:a", true],
    ]);
    expect(rows[1].buttons.map((b) => b.id)).toEqual(["watch:b", "cancel:b"]);
    expect(rows[1].progress).toBe(0.6);
    expect(rows[2].buttons.map((b) => b.id)).toEqual(["cancel:c"]);
    expect(rows[2].progress).toBe(0.25);
    expect(rows[3].buttons).toEqual([]);
    expect(hudActionIds(tray)).toEqual(
      new Set([
        "open:a",
        "deny:a",
        "approve:a",
        "open:b",
        "watch:b",
        "cancel:b",
        "open:c",
        "cancel:c",
        "open:d",
      ])
    );
  });

  test("the tray only opens over an idle HUD with jobs", () => {
    expect(
      view({ kind: "idle" }, { jobs: jobs(0), trayOpen: true }).shape
    ).toBe("hidden");
    expect(
      view({ kind: "dictating" }, { jobs: jobs(1), trayOpen: true }).shape
    ).toBe("capsule");
  });
});

describe("cleanCaption", () => {
  test("drops Electron's leading ellipsis", () => {
    expect(cleanCaption("… and then")).toBe("and then");
    expect(cleanCaption(undefined)).toBe("");
  });
});

describe("HudStepTracker", () => {
  test("keeps the request and up to three done steps while working", () => {
    const tracker = new HudStepTracker();
    let previous: NotchHudState = { kind: "idle" };
    const go = (next: NotchHudState) => {
      tracker.apply(previous, next);
      previous = next;
    };
    go({ kind: "agentListening", transcript: "plan my day" });
    expect(tracker.request).toBe("plan my day");
    go({ kind: "working", status: "one" });
    expect(tracker.done).toEqual([]);
    go({ kind: "working", status: "two" });
    go({ kind: "working", status: "three" });
    go({ kind: "working", status: "four" });
    go({ kind: "working", status: "five" });
    expect(tracker.done).toEqual(["two", "three", "four"]);
    go({ kind: "speaking", title: "Done" });
    expect(tracker.request).toBe("plan my day");
    go({ kind: "idle" });
    expect(tracker.request).toBeUndefined();
    expect(tracker.done).toEqual([]);
  });
});

describe("displays", () => {
  const left: HudDisplay = {
    id: 1,
    bounds: { x: 0, y: 0, width: 1920, height: 1080 },
    workArea: { x: 0, y: 0, width: 1920, height: 1040 },
    scaleFactor: 1,
  };
  const right: HudDisplay = {
    id: 2,
    bounds: { x: 1920, y: -200, width: 1280, height: 800 },
    workArea: { x: 1920, y: -152, width: 1280, height: 752 },
    scaleFactor: 1.5,
  };

  test("finds the display under the pointer, or the nearest one", () => {
    expect(displayAt([left, right], { x: 100, y: 100 })?.id).toBe(1);
    expect(displayAt([left, right], { x: 2000, y: 0 })?.id).toBe(2);
    expect(displayAt([left, right], { x: 5000, y: 0 })?.id).toBe(2);
    expect(displayAt([], { x: 0, y: 0 })).toBeNull();
  });

  test("follows the pointer when waking and stays put while shown", () => {
    const pointer = { x: 2500, y: 100 };
    expect(
      resolveHudDisplay([left, right], { waking: true, currentId: 1, pointer })
        ?.id
    ).toBe(2);
    expect(
      resolveHudDisplay([left, right], { waking: false, currentId: 1, pointer })
        ?.id
    ).toBe(1);
    // Its display was unplugged: move to the pointer's.
    expect(
      resolveHudDisplay([right], { waking: false, currentId: 1, pointer })?.id
    ).toBe(2);
  });

  test("centres the window on the work area, card 8px below its top", () => {
    const bounds = hudWindowBounds(right.workArea);
    expect(bounds).toEqual({
      x: 1920 + (1280 - HUD_WINDOW_WIDTH) / 2,
      y: -152,
      width: HUD_WINDOW_WIDTH,
      height: HUD_WINDOW_HEIGHT,
    });
    expect(HUD_TOP_GAP).toBe(8);
    // A taskbar on top pushes the work area down; so does the window.
    expect(hudWindowBounds({ x: 0, y: 48, width: 1920, height: 1032 }).y).toBe(
      48
    );
  });
});

describe("HudTrayController", () => {
  test("toggles open and closed", () => {
    const tray = new HudTrayController(500);
    expect(tray.toggle(0)).toBe(true);
    expect(tray.toggle(10)).toBe(false);
  });

  test("a press outside closes it; a press on a target doesn't", () => {
    const tray = new HudTrayController(500);
    tray.toggle(0);
    expect(tray.pointerPressed(100, true)).toBe(false);
    expect(tray.open).toBe(true);
    expect(tray.pointerPressed(200, false)).toBe(true);
    expect(tray.open).toBe(false);
  });

  test("the toggle that follows the closing press keeps it closed", () => {
    const tray = new HudTrayController(500);
    tray.toggle(0);
    tray.pointerPressed(1000, false);
    expect(tray.toggle(1200)).toBe(false);
    expect(tray.open).toBe(false);
    // The next one opens it again.
    expect(tray.toggle(1300)).toBe(true);
    tray.pointerPressed(2000, false);
    expect(tray.toggle(2600)).toBe(true);
  });
});
