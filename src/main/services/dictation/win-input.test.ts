import { describe, expect, it } from "bun:test";
import { createDictationTapDetector } from "./command-double-tap";
import {
  ALTGR_FAKE_CONTROL_SCAN,
  controlVStrokes,
  createWinKeyState,
  encodeKeyboardInputs,
  forwardWinTapSignal,
  inputLayoutForArch,
  KEYEVENTF_KEYUP,
  LLKHF_INJECTED,
  LLKHF_LOWER_IL_INJECTED,
  PASTE_BLOCKING_VKS,
  shouldReinstallWinHooks,
  VK,
  waitForModifiersReleased,
  WIN_ALL_MODIFIER_VKS,
  WIN_HOOK_WATCHDOG,
  WIN_MISSED_RELEASE_GAP_MS,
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
  return { message: WM_KEYDOWN, vkCode, scanCode, flags, time: 0 };
}

function up(vkCode: number, flags = 0, scanCode = 0): WinKeyEvent {
  return { message: WM_KEYUP, vkCode, scanCode, flags, time: 0 };
}

/** The same event with its hook timestamp set. */
function at(time: number, event: WinKeyEvent): WinKeyEvent {
  return { ...event, time };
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
      missedReleaseGapMs: WIN_MISSED_RELEASE_GAP_MS,
      ...extra,
    },
    isKeyDown
  );
}

/**
 * The OS side of a low-level hook: the async key state updates only after the
 * hook returns, and events on the secure desktop never reach the hook at all.
 */
function fakeKeyboard(
  modifier: DictationModifier,
  /** Keys a hook after ours swallows: the OS key state never sees them. */
  swallowed: readonly number[] = []
) {
  const osDown = new Set<number>();
  const queried: number[] = [];
  const state = stateFor(modifier, {}, (vk) => {
    queried.push(vk);
    return osDown.has(vk);
  });
  const apply = (event: WinKeyEvent) => {
    if (swallowed.includes(event.vkCode)) return;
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

/**
 * What startWinKeyTap hands the double-tap detector for one signal: the same
 * forwardWinTapSignal, and the same samples system-dictation.ts builds.
 */
function samplesFor(
  signal: WinTapSignal | null,
  time: number
): { at: number; commandDown: boolean; otherKey: boolean }[] {
  const samples: { at: number; commandDown: boolean; otherKey: boolean }[] =
    [];
  if (!signal) return samples;
  forwardWinTapSignal(signal, {
    onCommandFlag: (commandDown) =>
      samples.push({ at: time, commandDown, otherKey: false }),
    onOtherKeyDown: () =>
      samples.push({ at: time, commandDown: true, otherKey: true }),
  });
  return samples;
}

/**
 * Feeds timed hook events through the key state and the double-tap detector,
 * as the app does, and returns every action the detector gave.
 */
function tapRig(
  keys: { seen: (event: WinKeyEvent) => WinTapSignal | null },
  listening = false
) {
  const detector = createDictationTapDetector();
  const actions: ("start" | "stop")[] = [];
  return {
    actions,
    feed(event: WinKeyEvent) {
      for (const sample of samplesFor(keys.seen(event), event.time)) {
        const action = detector.push(sample, listening);
        if (action) actions.push(action);
      }
    },
  };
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
      expect(keys.seen(at(10_000, down(VK_A)))).toEqual({
        type: "command",
        down: false,
        missedUp: true,
      });
      expect(keys.seen(at(10_050, up(VK_A)))).toBeNull();
      expect(keys.seen(at(10_100, down(VK_A)))).toBeNull();
      expect(keys.seen(at(10_150, up(VK_A)))).toBeNull();

      // The next Win press is a normal press again.
      expect(keys.seen(at(10_200, down(VK.LWIN)))).toEqual({
        type: "command",
        down: true,
      });
      expect(keys.seen(at(10_250, up(VK.LWIN)))).toEqual({
        type: "command",
        down: false,
      });
    });

    it("treats a new press of the stale key as a fresh press", () => {
      const keys = fakeKeyboard("command");
      keys.seen(down(VK.LWIN));
      keys.seen(down(0x4c));
      keys.unseen(up(0x4c));
      keys.unseen(up(VK.LWIN));

      // The first key after unlock is Win itself: the OS had it up, so this is
      // no auto-repeat.
      expect(keys.seen(at(10_000, down(VK.LWIN)))).toEqual({
        type: "command",
        down: true,
        missedUp: true,
      });
      expect(keys.seen(at(10_080, up(VK.LWIN)))).toEqual({
        type: "command",
        down: false,
      });
    });

    it("drops a stale key when the other side goes down", () => {
      const keys = fakeKeyboard("control");
      keys.seen(down(VK.LCONTROL));
      keys.unseen(up(VK.LCONTROL));
      expect(keys.seen(at(5000, down(VK.RCONTROL)))).toEqual({
        type: "command",
        down: true,
        missedUp: true,
      });
      expect(keys.seen(at(5080, up(VK.RCONTROL)))).toEqual({
        type: "command",
        down: false,
      });
    });

    it("waits out the gap before calling a release missed", () => {
      const keys = fakeKeyboard("control");
      keys.seen(at(0, down(VK.LCONTROL)));
      keys.unseen(up(VK.LCONTROL));
      // At the gap or under: still read as held, and the OS isn't asked.
      expect(keys.seen(at(WIN_MISSED_RELEASE_GAP_MS, down(VK_A)))).toEqual({
        type: "other",
      });
      expect(keys.queried).toEqual([]);
      // Just past it, measured from the key's own last event.
      expect(
        keys.seen(at(WIN_MISSED_RELEASE_GAP_MS + 1, down(VK.LCONTROL)))
      ).toEqual({ type: "command", down: true, missedUp: true });
      expect(keys.queried).toEqual([VK.LCONTROL]);
    });

    it("measures the gap across the tick counter wrapping", () => {
      const keys = fakeKeyboard("control");
      const nearWrap = 0xffff_ff00;
      keys.seen(at(nearWrap, down(VK.LCONTROL)));
      keys.unseen(up(VK.LCONTROL));
      // 0x100 + 100 ms later, after GetTickCount wrapped to 0: a repeat,
      // though the OS says the key is up.
      expect(keys.seen(at(100, down(VK.LCONTROL)))).toBeNull();
      expect(keys.queried).toEqual([]);
      keys.unseen(up(VK.LCONTROL));
      // 5 s after that: a fresh press after a missed release.
      expect(keys.seen(at(5100, down(VK.LCONTROL)))).toEqual({
        type: "command",
        down: true,
        missedUp: true,
      });
    });

    it("needs a gap longer than any Windows repeat delay", () => {
      // The slowest repeat delay Windows offers is 1 s.
      expect(WIN_MISSED_RELEASE_GAP_MS).toBeGreaterThan(1000);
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
        [
          at(0, down(VK.LSHIFT)),
          at(1000, down(VK.LSHIFT)),
          at(4000, down(VK.LSHIFT)),
          at(4100, up(VK.LSHIFT)),
        ].map((event) => keys.seen(event))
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

      // A chord or auto-repeat inside the gap asks nothing either.
      keys.seen(at(1000, down(VK.LCONTROL)));
      keys.seen(at(1100, down(VK_A)));
      keys.seen(at(1600, down(VK.LCONTROL)));
      expect(keys.queried).toEqual([]);

      // After a long silence, a chord asks once about the held key, never
      // about the current one.
      keys.seen(at(5000, down(VK_A)));
      expect(keys.queried).toEqual([VK.LCONTROL]);
      // A held key that went silent and goes down again asks about that key.
      keys.seen(at(9000, down(VK.LCONTROL)));
      expect(keys.queried).toEqual([VK.LCONTROL, VK.LCONTROL]);
    });

    it("keeps the key held if the OS query throws", () => {
      const state = stateFor("control", {}, () => {
        throw new Error("koffi");
      });
      expect(
        run(state, [
          at(0, down(VK.LCONTROL)),
          at(5000, down(VK_A)),
          at(10_000, down(VK.LCONTROL)),
        ])
      ).toEqual([{ type: "command", down: true }, { type: "other" }, null]);
    });

    it("lets the double-tap detector start after an unlock", () => {
      const keys = fakeKeyboard("command");
      const rig = tapRig(keys);
      rig.feed(at(0, down(VK.LWIN)));
      rig.feed(at(50, down(0x4c)));
      keys.unseen(up(0x4c));
      keys.unseen(up(VK.LWIN));
      // Back from the lock screen, the user double-taps Win straight away.
      rig.feed(at(10_000, down(VK.LWIN)));
      rig.feed(at(10_080, up(VK.LWIN)));
      rig.feed(at(10_200, down(VK.LWIN)));
      rig.feed(at(10_260, up(VK.LWIN)));
      expect(rig.actions).toEqual(["start"]);
    });

    it("recovers after a gap just over the threshold (Ctrl+Alt+Del)", () => {
      const keys = fakeKeyboard("control");
      const rig = tapRig(keys);
      // Ctrl+Alt+Del: everything goes up on the secure desktop.
      rig.feed(at(0, down(VK.LCONTROL)));
      rig.feed(at(40, down(VK.LMENU)));
      rig.feed(at(80, down(0x2e)));
      keys.unseen(up(0x2e));
      keys.unseen(up(VK.LMENU));
      keys.unseen(up(VK.LCONTROL));
      // Cancel, then a double-tap of Ctrl once the gap has passed.
      const back = 80 + WIN_MISSED_RELEASE_GAP_MS + 20;
      rig.feed(at(back, down(VK.LCONTROL)));
      rig.feed(at(back + 70, up(VK.LCONTROL)));
      rig.feed(at(back + 200, down(VK.LCONTROL)));
      rig.feed(at(back + 260, up(VK.LCONTROL)));
      expect(rig.actions).toEqual(["start"]);
    });

    it("never counts the made-up release as a tap", () => {
      // A quick Win+L, and the first key after unlock is A: the release we
      // report then comes with a press that took no time at all.
      const keys = fakeKeyboard("command");
      const detector = createDictationTapDetector();
      const actions: (string | null)[] = [];
      const feed = (event: WinKeyEvent, time: number) => {
        for (const sample of samplesFor(keys.seen(event), time)) {
          actions.push(detector.push(sample, true));
        }
      };
      // The detector's own clock: the Win press reached it just now.
      feed(at(0, down(VK.LWIN)), 0);
      keys.unseen(up(VK.LWIN));
      feed(at(10_000, down(VK_A)), 100);
      // While listening, a tap would have been "stop".
      expect(actions).toEqual([null, null, null]);
    });
  });

  describe("a key another hook swallows (PowerToys, AutoHotkey, RDP)", () => {
    // Our hook sees the key go down and repeat, but the OS key state never
    // goes down, because a hook later in the chain doesn't pass it on.

    /** Holds `vk` from `from` for `holdMs`, repeating like Windows does. */
    function hold(
      rig: ReturnType<typeof tapRig>,
      vk: number,
      from: number,
      holdMs: number,
      repeatDelayMs: number,
      repeatEveryMs = 33
    ): void {
      rig.feed(at(from, down(vk)));
      for (let t = repeatDelayMs; t < holdMs; t += repeatEveryMs) {
        rig.feed(at(from + t, down(vk)));
      }
      rig.feed(at(from + holdMs, up(vk)));
    }

    it.each([
      [1000, 250],
      [1000, 500],
      [2000, 250],
      [2000, 500],
      [2000, 1000],
    ])(
      "doesn't start when Ctrl is held for %i ms (repeat delay %i ms)",
      (holdMs, repeatDelayMs) => {
        const keys = fakeKeyboard("control", WIN_MODIFIER_VKS.control);
        const rig = tapRig(keys);
        hold(rig, VK.LCONTROL, 0, holdMs, repeatDelayMs);
        expect(rig.actions).toEqual([]);
        expect(keys.queried).toEqual([]);
      }
    );

    it("doesn't stop a session while Ctrl is held for 2 s", () => {
      const keys = fakeKeyboard("control", WIN_MODIFIER_VKS.control);
      const rig = tapRig(keys, true);
      hold(rig, VK.LCONTROL, 0, 2000, 500);
      expect(rig.actions).toEqual([]);
    });

    it("doesn't start on hold, A, release, then one tap", () => {
      const keys = fakeKeyboard("control", WIN_MODIFIER_VKS.control);
      const rig = tapRig(keys);
      rig.feed(at(0, down(VK.LCONTROL)));
      rig.feed(at(150, down(VK_A)));
      rig.feed(at(200, up(VK_A)));
      rig.feed(at(250, up(VK.LCONTROL)));
      // One quick tap.
      rig.feed(at(400, down(VK.LCONTROL)));
      rig.feed(at(460, up(VK.LCONTROL)));
      expect(rig.actions).toEqual([]);
    });

    it("reads A while Ctrl is held as a chord", () => {
      const keys = fakeKeyboard("control", WIN_MODIFIER_VKS.control);
      expect(keys.seen(at(0, down(VK.LCONTROL)))).toEqual({
        type: "command",
        down: true,
      });
      expect(keys.seen(at(150, down(VK_A)))).toEqual({ type: "other" });
      // Still a chord after a long hold, as long as Ctrl keeps repeating.
      for (let t = 500; t <= 3000; t += 33) {
        expect(keys.seen(at(t, down(VK.LCONTROL)))).toBeNull();
      }
      expect(keys.seen(at(3010, down(VK_A)))).toEqual({ type: "other" });
      expect(keys.queried).toEqual([]);
    });

    it("keeps left and right apart while one of them repeats", () => {
      const keys = fakeKeyboard("control", WIN_MODIFIER_VKS.control);
      expect(keys.seen(at(0, down(VK.LCONTROL)))).toEqual({
        type: "command",
        down: true,
      });
      expect(keys.seen(at(100, down(VK.RCONTROL)))).toBeNull();
      // Only the last key pressed repeats.
      for (let t = 600; t <= 3000; t += 33) {
        expect(keys.seen(at(t, down(VK.RCONTROL)))).toBeNull();
      }
      expect(keys.seen(at(3010, up(VK.RCONTROL)))).toBeNull();
      expect(keys.seen(at(3020, up(VK.LCONTROL)))).toEqual({
        type: "command",
        down: false,
      });
    });

    it("still starts on a real double-tap", () => {
      const keys = fakeKeyboard("control", WIN_MODIFIER_VKS.control);
      const rig = tapRig(keys);
      rig.feed(at(0, down(VK.LCONTROL)));
      rig.feed(at(80, up(VK.LCONTROL)));
      rig.feed(at(200, down(VK.RCONTROL)));
      rig.feed(at(260, up(VK.RCONTROL)));
      expect(rig.actions).toEqual(["start"]);
    });
  });

  it("starts on a real double-tap when the OS sees the key", () => {
    const keys = fakeKeyboard("control");
    const rig = tapRig(keys);
    rig.feed(at(0, down(VK.LCONTROL)));
    rig.feed(at(80, up(VK.LCONTROL)));
    rig.feed(at(200, down(VK.LCONTROL)));
    rig.feed(at(260, up(VK.LCONTROL)));
    expect(rig.actions).toEqual(["start"]);
  });

  it("reads a long hold with real auto-repeat as no tap", () => {
    const keys = fakeKeyboard("control");
    const rig = tapRig(keys);
    rig.feed(at(0, down(VK.LCONTROL)));
    for (let t = 500; t < 2000; t += 33) rig.feed(at(t, down(VK.LCONTROL)));
    rig.feed(at(2000, up(VK.LCONTROL)));
    rig.feed(at(2100, down(VK.LCONTROL)));
    rig.feed(at(2160, up(VK.LCONTROL)));
    expect(rig.actions).toEqual([]);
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
      missedReleaseGapMs: WIN_MISSED_RELEASE_GAP_MS,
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
        missedReleaseGapMs: WIN_MISSED_RELEASE_GAP_MS,
      },
      (vk) => osDown.has(vk)
    );
    expect(withQuery.push(at(0, down(VK.LWIN)))).toEqual({
      type: "command",
      down: true,
    });
    osDown.delete(VK.LWIN);
    // A repeat inside the gap, even though the OS says it's up.
    expect(withQuery.push(at(500, down(VK.LWIN)))).toBeNull();
    expect(withQuery.push(at(5000, down(VK_A)))).toEqual({
      type: "command",
      down: false,
      missedUp: true,
    });
  });
});

describe("shouldReinstallWinHooks", () => {
  const config = WIN_HOOK_WATCHDOG;
  const never = Number.POSITIVE_INFINITY;

  it("leaves working hooks alone: their last call is as new as the last input", () => {
    expect(
      shouldReinstallWinHooks(
        { sinceCallbackMs: 40, sinceInputMs: 40, sinceReinstallMs: never },
        config
      )
    ).toBe(false);
    // Idle: no input and no calls for a long time.
    expect(
      shouldReinstallWinHooks(
        { sinceCallbackMs: 600_000, sinceInputMs: 600_000, sinceReinstallMs: never },
        config
      )
    ).toBe(false);
  });

  it("reinstalls when the system saw input clearly newer than the hooks' last call", () => {
    expect(
      shouldReinstallWinHooks(
        { sinceCallbackMs: 20_000, sinceInputMs: 100, sinceReinstallMs: never },
        config
      )
    ).toBe(true);
  });

  it("needs a clear margin, not a few ms of delivery lag", () => {
    const edge = config.staleMs;
    expect(
      shouldReinstallWinHooks(
        { sinceCallbackMs: edge, sinceInputMs: 0, sinceReinstallMs: never },
        config
      )
    ).toBe(false);
    expect(
      shouldReinstallWinHooks(
        { sinceCallbackMs: edge + 1, sinceInputMs: 0, sinceReinstallMs: never },
        config
      )
    ).toBe(true);
  });

  it("reinstalls at most once per minReinstallMs (an admin window in front keeps it stale)", () => {
    const stale = { sinceCallbackMs: 20_000, sinceInputMs: 0 };
    expect(
      shouldReinstallWinHooks(
        { ...stale, sinceReinstallMs: config.minReinstallMs - 1 },
        config
      )
    ).toBe(false);
    expect(
      shouldReinstallWinHooks(
        { ...stale, sinceReinstallMs: config.minReinstallMs },
        config
      )
    ).toBe(true);
  });

  it("does nothing when the last input time can't be read", () => {
    for (const sinceInputMs of [Number.NaN, -1, Number.POSITIVE_INFINITY]) {
      expect(
        shouldReinstallWinHooks(
          { sinceCallbackMs: 20_000, sinceInputMs, sinceReinstallMs: never },
          config
        )
      ).toBe(false);
    }
  });

  it("checks no more often than every few seconds", () => {
    expect(config.checkMs).toBeGreaterThanOrEqual(1_000);
    expect(config.minReinstallMs).toBeGreaterThan(config.checkMs);
  });

  it("runs from its source text, as the hook worker loads it", () => {
    const rebuilt = new Function(
      `return (${shouldReinstallWinHooks.toString()});`
    )() as typeof shouldReinstallWinHooks;
    expect(
      rebuilt(
        { sinceCallbackMs: 20_000, sinceInputMs: 0, sinceReinstallMs: never },
        config
      )
    ).toBe(true);
    expect(
      rebuilt(
        { sinceCallbackMs: 10, sinceInputMs: 10, sinceReinstallMs: never },
        config
      )
    ).toBe(false);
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
