import { describe, expect, it } from "bun:test";
import { createDictationTapDetector } from "./command-double-tap";
import {
  ALTGR_FAKE_CONTROL_SCAN,
  controlVStrokes,
  createWinKeyState,
  encodeKeyboardInputs,
  inputLayoutForArch,
  KEYEVENTF_KEYUP,
  LLKHF_INJECTED,
  LLKHF_LOWER_IL_INJECTED,
  PASTE_BLOCKING_VKS,
  VK,
  waitForModifiersReleased,
  WIN_ALL_MODIFIER_VKS,
  WIN_MODIFIER_VKS,
  WM_KEYDOWN,
  WM_KEYUP,
  WM_SYSKEYDOWN,
  WM_SYSKEYUP,
  type WinKeyEvent,
  type WinKeyStateConfig,
  type WinTapSignal,
} from "./win-input";
import type { DictationModifier } from "../../../shared/dictation-shortcut";

const VK_A = 0x41;

function down(vkCode: number, flags = 0, scanCode = 0): WinKeyEvent {
  return { message: WM_KEYDOWN, vkCode, scanCode, flags };
}

function up(vkCode: number, flags = 0, scanCode = 0): WinKeyEvent {
  return { message: WM_KEYUP, vkCode, scanCode, flags };
}

function stateFor(
  modifier: DictationModifier,
  extra: Partial<WinKeyStateConfig> = {},
  isKeyDown?: (vk: number) => boolean
) {
  return createWinKeyState(
    {
      targetVks: WIN_MODIFIER_VKS[modifier],
      modifierVks: WIN_ALL_MODIFIER_VKS,
      includeInjected: false,
      reportInjected: false,
      ...extra,
    },
    isKeyDown
  );
}

/**
 * The OS side of a low-level hook: the async key state updates only after the
 * hook returns, and events on the secure desktop never reach the hook at all.
 */
function fakeKeyboard(modifier: DictationModifier) {
  const osDown = new Set<number>();
  const queried: number[] = [];
  const state = stateFor(modifier, {}, (vk) => {
    queried.push(vk);
    return osDown.has(vk);
  });
  const apply = (event: WinKeyEvent) => {
    if (event.message === WM_KEYDOWN || event.message === WM_SYSKEYDOWN) {
      osDown.add(event.vkCode);
    } else {
      osDown.delete(event.vkCode);
    }
  };
  return {
    queried,
    /** The hook sees the event, then the OS updates its key state. */
    seen(event: WinKeyEvent): WinTapSignal | null {
      const signal = state.push(event);
      apply(event);
      return signal;
    },
    /** Happens on the secure desktop: only the OS sees it. */
    unseen(event: WinKeyEvent): void {
      apply(event);
    },
  };
}

/** What startWinKeyTap hands the double-tap detector for one signal. */
function samplesFor(
  signal: WinTapSignal | null,
  at: number
): { at: number; commandDown: boolean; otherKey: boolean }[] {
  if (!signal || signal.type === "injected") return [];
  if (signal.type === "other") {
    return [{ at, commandDown: true, otherKey: true }];
  }
  const samples = [{ at, commandDown: signal.down, otherKey: false }];
  if (signal.missedUp) {
    samples.unshift({ at, commandDown: false, otherKey: false });
  }
  return samples;
}

function run(
  state: ReturnType<typeof createWinKeyState>,
  events: WinKeyEvent[]
): (WinTapSignal | null)[] {
  return events.map((event) => state.push(event));
}

describe("Windows modifier mapping", () => {
  it("maps each dictation modifier to its left and right keys", () => {
    expect(WIN_MODIFIER_VKS.control).toEqual(
      expect.arrayContaining([VK.LCONTROL, VK.RCONTROL])
    );
    expect(WIN_MODIFIER_VKS.shift).toEqual(
      expect.arrayContaining([VK.LSHIFT, VK.RSHIFT])
    );
    // option is Alt, command is the Windows key.
    expect(WIN_MODIFIER_VKS.option).toEqual(
      expect.arrayContaining([VK.LMENU, VK.RMENU])
    );
    expect(WIN_MODIFIER_VKS.command).toEqual([VK.LWIN, VK.RWIN]);
  });

  it("keeps the modifier sets apart", () => {
    const all = Object.values(WIN_MODIFIER_VKS).flat();
    expect(new Set(all).size).toBe(all.length);
  });
});

describe("createWinKeyState", () => {
  it("reports the shortcut going down and up", () => {
    const state = stateFor("control");
    expect(run(state, [down(VK.LCONTROL), up(VK.LCONTROL)])).toEqual([
      { type: "command", down: true },
      { type: "command", down: false },
    ]);
  });

  it.each([
    ["control", VK.LCONTROL, VK.RCONTROL],
    ["shift", VK.LSHIFT, VK.RSHIFT],
    ["option", VK.LMENU, VK.RMENU],
    ["command", VK.LWIN, VK.RWIN],
  ] as const)("hears both sides of %s", (modifier, left, right) => {
    for (const vk of [left, right]) {
      const state = stateFor(modifier);
      expect(run(state, [down(vk), up(vk)])).toEqual([
        { type: "command", down: true },
        { type: "command", down: false },
      ]);
    }
  });

  it("stays down while either side is held", () => {
    const state = stateFor("control");
    expect(
      run(state, [
        down(VK.LCONTROL),
        down(VK.RCONTROL),
        up(VK.LCONTROL),
        up(VK.RCONTROL),
      ])
    ).toEqual([
      { type: "command", down: true },
      null,
      null,
      { type: "command", down: false },
    ]);
  });

  it("ignores auto-repeat of a held shortcut", () => {
    const state = stateFor("shift");
    expect(
      run(state, [down(VK.LSHIFT), down(VK.LSHIFT), down(VK.LSHIFT)])
    ).toEqual([{ type: "command", down: true }, null, null]);
  });

  it("reads Alt from WM_SYSKEYDOWN and WM_SYSKEYUP", () => {
    const state = stateFor("option");
    expect(
      run(state, [
        {
          message: WM_SYSKEYDOWN,
          vkCode: VK.LMENU,
          scanCode: 0x38,
          flags: 0x20,
        },
        { message: WM_SYSKEYUP, vkCode: VK.LMENU, scanCode: 0x38, flags: 0xa0 },
      ])
    ).toEqual([
      { type: "command", down: true },
      { type: "command", down: false },
    ]);
  });

  it("ignores messages that aren't key down or up", () => {
    const state = stateFor("control");
    expect(
      state.push({
        message: 0x0200,
        vkCode: VK.LCONTROL,
        scanCode: 0,
        flags: 0,
      })
    ).toBeNull();
  });

  it("reports another key pressed while the shortcut is held", () => {
    const state = stateFor("control");
    expect(
      run(state, [down(VK.LCONTROL), down(VK_A), up(VK_A), up(VK.LCONTROL)])
    ).toEqual([
      { type: "command", down: true },
      { type: "other" },
      null,
      { type: "command", down: false },
    ]);
  });

  it("ignores other keys when the shortcut isn't held", () => {
    const state = stateFor("control");
    expect(run(state, [down(VK_A), up(VK_A)])).toEqual([null, null]);
  });

  it("doesn't treat another modifier as a chord, like macOS", () => {
    const state = stateFor("control");
    expect(
      run(state, [down(VK.LCONTROL), down(VK.LSHIFT), down(VK.CAPITAL)])
    ).toEqual([{ type: "command", down: true }, null, null]);
  });

  it("ignores the fake left Ctrl that AltGr sends", () => {
    const control = stateFor("control");
    expect(
      run(control, [
        down(VK.LCONTROL, 0, ALTGR_FAKE_CONTROL_SCAN),
        up(VK.LCONTROL, 0, ALTGR_FAKE_CONTROL_SCAN),
      ])
    ).toEqual([null, null]);

    // AltGr itself is the right Alt key.
    const option = stateFor("option");
    expect(
      run(option, [
        down(VK.LCONTROL, 0, ALTGR_FAKE_CONTROL_SCAN),
        down(VK.RMENU, 1),
        up(VK.LCONTROL, 0, ALTGR_FAKE_CONTROL_SCAN),
        up(VK.RMENU, 1),
      ])
    ).toEqual([
      null,
      { type: "command", down: true },
      null,
      { type: "command", down: false },
    ]);
  });

  describe("injected input", () => {
    it.each([
      ["LLKHF_INJECTED", LLKHF_INJECTED],
      ["LLKHF_LOWER_IL_INJECTED", LLKHF_LOWER_IL_INJECTED],
    ])("ignores events flagged %s", (_name, flag) => {
      const state = stateFor("control");
      expect(
        run(state, [
          down(VK.LCONTROL, flag),
          down(VK.V, flag),
          up(VK.V, flag),
          up(VK.LCONTROL, flag),
        ])
      ).toEqual([null, null, null, null]);
    });

    it("doesn't let our own Ctrl+V break a real held shortcut", () => {
      const state = stateFor("control");
      expect(
        run(state, [
          down(VK.LCONTROL),
          down(VK.CONTROL, LLKHF_INJECTED),
          down(VK.V, LLKHF_INJECTED),
          up(VK.V, LLKHF_INJECTED),
          up(VK.CONTROL, LLKHF_INJECTED),
          up(VK.LCONTROL),
        ])
      ).toEqual([
        { type: "command", down: true },
        null,
        null,
        null,
        null,
        { type: "command", down: false },
      ]);
    });

    it("reports filtered events when asked, without the typed key", () => {
      const state = stateFor("control", { reportInjected: true });
      expect(
        run(state, [
          down(VK.LCONTROL, LLKHF_INJECTED),
          down(VK_A, LLKHF_INJECTED),
          up(VK_A, LLKHF_INJECTED),
          up(VK.LCONTROL, LLKHF_INJECTED),
        ])
      ).toEqual([
        { type: "injected", vkCode: VK.LCONTROL, down: true },
        { type: "injected", vkCode: 0, down: true },
        { type: "injected", vkCode: 0, down: false },
        { type: "injected", vkCode: VK.LCONTROL, down: false },
      ]);
    });

    it("treats injected events as real only in the test mode", () => {
      const state = stateFor("control", { includeInjected: true });
      expect(
        run(state, [
          down(VK.LCONTROL, LLKHF_INJECTED),
          up(VK.LCONTROL, LLKHF_INJECTED),
        ])
      ).toEqual([
        { type: "command", down: true },
        { type: "command", down: false },
      ]);
    });
  });

  describe("a key-up the hook never saw (secure desktop)", () => {
    it("drops the stale key before reporting another key", () => {
      // Win+L: Win down, L down, then both go up on the lock screen.
      const keys = fakeKeyboard("command");
      expect(keys.seen(down(VK.LWIN))).toEqual({ type: "command", down: true });
      expect(keys.seen(down(0x4c))).toEqual({ type: "other" });
      keys.unseen(up(0x4c));
      keys.unseen(up(VK.LWIN));

      // After unlock: the first key reports the missed release, then nothing.
      expect(keys.seen(down(VK_A))).toEqual({ type: "command", down: false });
      expect(keys.seen(up(VK_A))).toBeNull();
      expect(keys.seen(down(VK_A))).toBeNull();
      expect(keys.seen(up(VK_A))).toBeNull();

      // The next Win press is a normal press again.
      expect(keys.seen(down(VK.LWIN))).toEqual({ type: "command", down: true });
      expect(keys.seen(up(VK.LWIN))).toEqual({ type: "command", down: false });
    });

    it("treats a new press of the stale key as a fresh press", () => {
      const keys = fakeKeyboard("command");
      keys.seen(down(VK.LWIN));
      keys.seen(down(0x4c));
      keys.unseen(up(0x4c));
      keys.unseen(up(VK.LWIN));

      // The first key after unlock is Win itself: the OS had it up, so this is
      // no auto-repeat.
      expect(keys.seen(down(VK.LWIN))).toEqual({
        type: "command",
        down: true,
        missedUp: true,
      });
      expect(keys.seen(up(VK.LWIN))).toEqual({ type: "command", down: false });
    });

    it("drops a stale key when the other side goes down", () => {
      const keys = fakeKeyboard("control");
      keys.seen(down(VK.LCONTROL));
      keys.unseen(up(VK.LCONTROL));
      expect(keys.seen(down(VK.RCONTROL))).toEqual({
        type: "command",
        down: true,
        missedUp: true,
      });
      expect(keys.seen(up(VK.RCONTROL))).toEqual({
        type: "command",
        down: false,
      });
    });

    it("keeps a key that is really still held", () => {
      const keys = fakeKeyboard("control");
      keys.seen(down(VK.LCONTROL));
      // Left+right together: the left one is still down.
      expect(keys.seen(down(VK.RCONTROL))).toBeNull();
      expect(keys.seen(up(VK.RCONTROL))).toBeNull();
      expect(keys.seen(down(VK_A))).toEqual({ type: "other" });
      expect(keys.seen(up(VK.LCONTROL))).toEqual({
        type: "command",
        down: false,
      });
    });

    it("still ignores real auto-repeat", () => {
      const keys = fakeKeyboard("shift");
      expect(
        [down(VK.LSHIFT), down(VK.LSHIFT), down(VK.LSHIFT), up(VK.LSHIFT)].map(
          (event) => keys.seen(event)
        )
      ).toEqual([
        { type: "command", down: true },
        null,
        null,
        { type: "command", down: false },
      ]);
    });

    it("asks the OS only on the paths a stale key could change", () => {
      const keys = fakeKeyboard("control");
      // A tap, and typing without the shortcut: no native calls at all.
      keys.seen(down(VK.LCONTROL));
      keys.seen(up(VK.LCONTROL));
      keys.seen(down(VK_A));
      keys.seen(up(VK_A));
      keys.seen(down(VK.LSHIFT));
      keys.seen(up(VK.LSHIFT));
      expect(keys.queried).toEqual([]);

      // A chord asks once about the held key; never about the current one.
      keys.seen(down(VK.LCONTROL));
      keys.seen(down(VK_A));
      expect(keys.queried).toEqual([VK.LCONTROL]);
      // Auto-repeat of the held key asks about that key only.
      keys.seen(down(VK.LCONTROL));
      expect(keys.queried).toEqual([VK.LCONTROL, VK.LCONTROL]);
    });

    it("keeps the key held if the OS query throws", () => {
      const state = stateFor("control", {}, () => {
        throw new Error("koffi");
      });
      expect(
        run(state, [down(VK.LCONTROL), down(VK_A), down(VK.LCONTROL)])
      ).toEqual([{ type: "command", down: true }, { type: "other" }, null]);
    });

    it("lets the double-tap detector start after an unlock", () => {
      const detector = createDictationTapDetector();
      const keys = fakeKeyboard("command");
      const actions: (string | null)[] = [];
      const feed = (at: number, event: WinKeyEvent) => {
        for (const sample of samplesFor(keys.seen(event), at)) {
          actions.push(detector.push(sample, false));
        }
      };
      feed(0, down(VK.LWIN));
      feed(50, down(0x4c));
      keys.unseen(up(0x4c));
      keys.unseen(up(VK.LWIN));
      // Back from the lock screen, the user double-taps Win straight away.
      feed(10_000, down(VK.LWIN));
      feed(10_080, up(VK.LWIN));
      feed(10_200, down(VK.LWIN));
      feed(10_260, up(VK.LWIN));
      expect(actions.at(-1)).toBe("start");
    });
  });

  it("feeds the double-tap detector like the macOS tap", () => {
    const state = stateFor("control");
    const detector = createDictationTapDetector();
    const timeline: [number, WinKeyEvent][] = [
      [0, down(VK.LCONTROL)],
      [80, up(VK.LCONTROL)],
      [200, down(VK.RCONTROL)],
      [260, up(VK.RCONTROL)],
    ];
    const actions = timeline.map(([at, event]) => {
      const signal = state.push(event);
      if (!signal || signal.type === "injected") return null;
      return detector.push(
        signal.type === "other"
          ? { at, commandDown: true, otherKey: true }
          : { at, commandDown: signal.down, otherKey: false },
        false
      );
    });
    expect(actions).toEqual([null, null, null, "start"]);
  });

  it("runs from its own source text, as the hook worker does", () => {
    const rebuilt = new Function(
      `return (${createWinKeyState.toString()});`
    )() as typeof createWinKeyState;
    const state = rebuilt({
      targetVks: WIN_MODIFIER_VKS.command,
      modifierVks: WIN_ALL_MODIFIER_VKS,
      includeInjected: false,
      reportInjected: false,
    });
    expect(run(state, [down(VK.LWIN), down(VK_A), up(VK.LWIN)])).toEqual([
      { type: "command", down: true },
      { type: "other" },
      { type: "command", down: false },
    ]);

    // With the OS query injected, as the worker passes GetAsyncKeyState.
    const osDown = new Set<number>([VK.LWIN]);
    const withQuery = rebuilt(
      {
        targetVks: WIN_MODIFIER_VKS.command,
        modifierVks: WIN_ALL_MODIFIER_VKS,
        includeInjected: false,
        reportInjected: false,
      },
      (vk) => osDown.has(vk)
    );
    expect(withQuery.push(down(VK.LWIN))).toEqual({
      type: "command",
      down: true,
    });
    osDown.delete(VK.LWIN);
    expect(withQuery.push(down(VK_A))).toEqual({
      type: "command",
      down: false,
    });
  });
});

describe("INPUT layout", () => {
  it.each(["x64", "arm64"])("uses the 64-bit layout on %s", (arch) => {
    expect(inputLayoutForArch(arch)).toEqual({
      size: 40,
      type: 0,
      ki: 8,
      wVk: 8,
      wScan: 10,
      dwFlags: 12,
      time: 16,
      dwExtraInfo: 24,
      pointerSize: 8,
    });
  });

  it("uses the 32-bit layout on ia32", () => {
    expect(inputLayoutForArch("ia32")).toMatchObject({
      size: 28,
      ki: 4,
      wVk: 4,
      dwExtraInfo: 16,
      pointerSize: 4,
    });
  });

  it("has no layout for other arches", () => {
    expect(inputLayoutForArch("arm")).toBeNull();
    expect(inputLayoutForArch("riscv64")).toBeNull();
  });

  it("matches Koffi's layout of the Win32 structs", async () => {
    let koffi: typeof import("koffi");
    try {
      koffi = (await import("koffi")).default;
    } catch {
      console.warn("koffi is unavailable; skipping the layout cross-check");
      return;
    }
    const KEYBDINPUT = koffi.struct({
      wVk: "uint16",
      wScan: "uint16",
      dwFlags: "uint32",
      time: "uint32",
      dwExtraInfo: "uintptr",
    });
    const MOUSEINPUT = koffi.struct({
      dx: "int32",
      dy: "int32",
      mouseData: "uint32",
      dwFlags: "uint32",
      time: "uint32",
      dwExtraInfo: "uintptr",
    });
    const HARDWAREINPUT = koffi.struct({
      uMsg: "uint32",
      wParamL: "uint16",
      wParamH: "uint16",
    });
    const INPUT = koffi.struct({
      type: "uint32",
      u: koffi.union({ mi: MOUSEINPUT, ki: KEYBDINPUT, hi: HARDWAREINPUT }),
    });
    const layout = inputLayoutForArch(process.arch);
    if (!layout) return;
    const ki = koffi.offsetof(INPUT, "u");
    expect(koffi.sizeof(INPUT)).toBe(layout.size);
    expect(ki).toBe(layout.ki);
    expect(ki + koffi.offsetof(KEYBDINPUT, "wScan")).toBe(layout.wScan);
    expect(ki + koffi.offsetof(KEYBDINPUT, "dwFlags")).toBe(layout.dwFlags);
    expect(ki + koffi.offsetof(KEYBDINPUT, "time")).toBe(layout.time);
    expect(ki + koffi.offsetof(KEYBDINPUT, "dwExtraInfo")).toBe(
      layout.dwExtraInfo
    );
  });

  it("encodes Ctrl+V as four keyboard INPUTs", () => {
    const layout = inputLayoutForArch("x64")!;
    const strokes = controlVStrokes((vk) => (vk === VK.CONTROL ? 0x1d : 0x2f));
    const buffer = encodeKeyboardInputs(strokes, layout);

    expect(buffer.length).toBe(160);
    const records = strokes.map((_, index) => {
      const base = index * layout.size;
      return {
        type: buffer.readUInt32LE(base),
        padding: buffer.readUInt32LE(base + 4),
        vk: buffer.readUInt16LE(base + layout.wVk),
        scan: buffer.readUInt16LE(base + layout.wScan),
        flags: buffer.readUInt32LE(base + layout.dwFlags),
        extra: buffer.readBigUInt64LE(base + layout.dwExtraInfo),
      };
    });
    expect(records).toEqual([
      { type: 1, padding: 0, vk: VK.CONTROL, scan: 0x1d, flags: 0, extra: 0n },
      { type: 1, padding: 0, vk: VK.V, scan: 0x2f, flags: 0, extra: 0n },
      {
        type: 1,
        padding: 0,
        vk: VK.V,
        scan: 0x2f,
        flags: KEYEVENTF_KEYUP,
        extra: 0n,
      },
      {
        type: 1,
        padding: 0,
        vk: VK.CONTROL,
        scan: 0x1d,
        flags: KEYEVENTF_KEYUP,
        extra: 0n,
      },
    ]);
  });

  it("encodes the 32-bit layout without padding after type", () => {
    const layout = inputLayoutForArch("ia32")!;
    const buffer = encodeKeyboardInputs(
      [{ vk: VK.V, scan: 0x2f, up: true, extended: true }],
      layout
    );
    expect(buffer.length).toBe(28);
    expect(buffer.readUInt32LE(0)).toBe(1);
    expect(buffer.readUInt16LE(4)).toBe(VK.V);
    expect(buffer.readUInt16LE(6)).toBe(0x2f);
    expect(buffer.readUInt32LE(8)).toBe(3);
  });
});

describe("waitForModifiersReleased", () => {
  function fakeClock() {
    let time = 0;
    return {
      now: () => time,
      sleep: async (ms: number) => {
        time += ms;
      },
    };
  }

  it("resolves at once when nothing is held", async () => {
    const clock = fakeClock();
    const checked: number[] = [];
    const released = await waitForModifiersReleased({
      isDown: (vk) => {
        checked.push(vk);
        return false;
      },
      timeoutMs: 1000,
      pollMs: 15,
      ...clock,
    });
    expect(released).toBe(true);
    expect(clock.now()).toBe(0);
    expect(checked).toEqual([...PASTE_BLOCKING_VKS]);
  });

  it("checks left and right of every modifier", () => {
    expect([...PASTE_BLOCKING_VKS].sort()).toEqual(
      [
        VK.LSHIFT,
        VK.RSHIFT,
        VK.LCONTROL,
        VK.RCONTROL,
        VK.LMENU,
        VK.RMENU,
        VK.LWIN,
        VK.RWIN,
      ].sort()
    );
  });

  it("waits until the held key is released", async () => {
    const clock = fakeClock();
    const released = await waitForModifiersReleased({
      // Right Shift held for the first 100 ms.
      isDown: (vk) => vk === VK.RSHIFT && clock.now() < 100,
      timeoutMs: 1000,
      pollMs: 15,
      ...clock,
    });
    expect(released).toBe(true);
    expect(clock.now()).toBe(105);
  });

  it("gives up after the timeout", async () => {
    const clock = fakeClock();
    const released = await waitForModifiersReleased({
      isDown: (vk) => vk === VK.LWIN,
      timeoutMs: 300,
      pollMs: 15,
      ...clock,
    });
    expect(released).toBe(false);
    expect(clock.now()).toBeGreaterThanOrEqual(300);
    expect(clock.now()).toBeLessThan(315);
  });
});
