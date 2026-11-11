import { afterAll, describe, expect, it } from "bun:test";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DictationTapUnavailable } from "./mac-command-tap";
import {
  LLKHF_INJECTED,
  VK,
  WM_KEYDOWN,
  WM_KEYUP,
  WM_SYSKEYDOWN,
  WM_SYSKEYUP,
} from "./win-input";
import {
  createWinHookWatchdog,
  startWinKeyTap,
  WIN_HOOK_RETRY_FIRST_MS,
  WIN_HOOK_SILENT_MS,
  WIN_HOOK_WATCHDOG_INTERVAL_MS,
  type WinHookTimings,
  type WinKeyTapTesting,
} from "./win-key-tap";
import type { DictationModifier } from "../../../shared/dictation-shortcut";

/**
 * These tests run the real hook worker against a scripted stand-in for Koffi
 * and user32: PeekMessageW delivers one hook call per pump, like Windows does
 * for a WH_KEYBOARD_LL hook, and every native call is logged to a file.
 */

const VK_A = 0x41;
const VK_L = 0x4c;
const NEXT_HOOK_RESULT = 7;
const tempDir = mkdtempSync(path.join(tmpdir(), "win-key-tap-test-"));
let scenarioCount = 0;

afterAll(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

interface ScriptedEvent {
  message: number;
  vkCode: number;
  flags?: number;
  scanCode?: number;
  nCode?: number;
  decodeThrows?: boolean;
  /** Happens on the secure desktop: the OS key state changes, no hook call. */
  unseen?: boolean;
  /**
   * Swallowed by a hook that runs after ours: we see it, the OS key state
   * never changes.
   */
  swallowed?: boolean;
  /** KBDLLHOOKSTRUCT.time; 1000 when unset. */
  time?: number;
}

interface Scenario {
  events: ScriptedEvent[];
  hookFails?: boolean;
  loadThrows?: boolean;
}

interface NativeLog {
  loaded: string[];
  hookArgs: { id: number; sameCallback: boolean; threadId: number } | null;
  callNext: { sameHook: boolean; nCode: number; wParam: number }[];
  returns: unknown[];
  unhooked: boolean | null;
  unregistered: unknown[];
  asyncQueries: number[];
}

function writeFakeKoffi(scenario: Scenario): {
  koffiPath: string;
  logPath: string;
} {
  scenarioCount += 1;
  // A fresh folder each time: Bun caches what a folder held when it resolved.
  const dir = path.join(tempDir, `scenario-${scenarioCount}`);
  mkdirSync(dir);
  const koffiPath = path.join(dir, "fake-koffi.cjs");
  const logPath = path.join(dir, "log.json");
  const source = `
const fs = require("node:fs");
const scenario = ${JSON.stringify(scenario)};
const logPath = ${JSON.stringify(logPath)};
const CALLBACK_ID = 77;
const HOOK = 0xabcn;
const log = { loaded: [], hookArgs: null, callNext: [], returns: [], unhooked: null, unregistered: [], asyncQueries: [] };
const flush = () => fs.writeFileSync(logPath, JSON.stringify(log));
flush();
const queue = scenario.events.slice();
const pointers = new Map();
let nextPointer = 0x1000n;
let callback = null;
const nap = new Int32Array(new SharedArrayBuffer(4));
// The async key state, which Windows updates after the hook returns.
const osDown = new Set();
const applyToOs = (event) => {
  if (event.swallowed) return;
  if (event.message === 0x100 || event.message === 0x104) osDown.add(event.vkCode);
  else osDown.delete(event.vkCode);
};

const impl = {
  SetWindowsHookExW(id, cb, _module, threadId) {
    // The keyboard hook is first. The mouse hook (id 14) must not overwrite it.
    if (id === 13) {
      log.hookArgs = { id, sameCallback: cb === CALLBACK_ID, threadId };
    }
    flush();
    return scenario.hookFails ? null : HOOK;
  },
  CallNextHookEx(hook, nCode, wParam) {
    log.callNext.push({ sameHook: hook === HOOK, nCode, wParam });
    return ${NEXT_HOOK_RESULT};
  },
  UnhookWindowsHookEx(hook) {
    log.unhooked = hook === HOOK;
    flush();
    return 1;
  },
  MsgWaitForMultipleObjectsEx() {
    Atomics.wait(nap, 0, 0, 2);
    return 0;
  },
  PeekMessageW() {
    let event = queue.shift();
    while (event && event.unseen) {
      applyToOs(event);
      event = queue.shift();
    }
    if (event) {
      const pointer = nextPointer++;
      pointers.set(pointer, event);
      log.returns.push(callback(event.nCode ?? 0, event.message, pointer));
      applyToOs(event);
      flush();
    }
    return 0;
  },
  GetAsyncKeyState(vk) {
    log.asyncQueries.push(vk);
    return osDown.has(vk) ? -32768 : 0;
  },
  GetModuleHandleW() {
    return 0x400000n;
  },
  GetTickCount() {
    return 1005;
  },
};

module.exports = {
  load(name) {
    if (scenario.loadThrows) throw new Error("cannot load " + name);
    log.loaded.push(name);
    return {
      func(signature) {
        const name = signature.match(/(\\w+)\\s*\\(/)[1];
        if (!impl[name]) throw new Error("unexpected function " + name);
        return impl[name];
      },
    };
  },
  struct: (name) => ({ name }),
  proto: (signature) => ({ signature }),
  pointer: (type) => type,
  register(fn) {
    if (callback === null) {
      callback = fn;
      return CALLBACK_ID;
    }
    return CALLBACK_ID + 1;
  },
  unregister(id) {
    log.unregistered.push(id);
    flush();
  },
  decode(pointer) {
    const event = pointers.get(pointer);
    if (event.decodeThrows) throw new Error("bad pointer");
    return { vkCode: event.vkCode, scanCode: event.scanCode ?? 0, flags: event.flags ?? 0, time: event.time ?? 1000, dwExtraInfo: 0 };
  },
};
`;
  writeFileSync(koffiPath, source);
  return { koffiPath, logPath };
}

type Recorded =
  | "ready"
  | "other"
  | `command:${boolean}`
  | `injected:${number}:${boolean}`
  | `failed:${string}`;

async function runTap(
  scenario: Scenario,
  options: {
    modifier?: DictationModifier;
    testing?: Omit<WinKeyTapTesting, "koffiPath" | "onExit">;
    settleMs?: number;
  } = {}
): Promise<{ events: Recorded[]; log: NativeLog; exitCode: number }> {
  const { koffiPath, logPath } = writeFakeKoffi(scenario);
  const events: Recorded[] = [];
  let exitCode = -1;
  let exited: () => void = () => {};
  const exit = new Promise<void>((resolve) => {
    exited = resolve;
  });

  const stop = startWinKeyTap(
    {
      onReady: () => events.push("ready"),
      onCommandFlag: (down) => events.push(`command:${down}`),
      onOtherKeyDown: () => events.push("other"),
      onFailed: (error) => events.push(`failed:${error.name}`),
    },
    options.modifier ?? "control",
    {
      ...options.testing,
      onInjectedKey: options.testing?.onInjectedKey
        ? (key) => {
            events.push(`injected:${key.vkCode}:${key.down}`);
          }
        : undefined,
      koffiPath,
      onExit: (code) => {
        exitCode = code;
        exited();
      },
    }
  );

  // A cold Worker can take a few hundred ms to start (seen on Windows CI), so
  // wait until the hook is in or has failed before timing the delivery.
  const deadline = Date.now() + 5000;
  while (
    Date.now() < deadline &&
    !events.some((event) => event === "ready" || event.startsWith("failed:"))
  ) {
    await Bun.sleep(5);
  }
  // Every scripted event is delivered within a few pump turns.
  await Bun.sleep(options.settleMs ?? 150);
  stop();
  await Promise.race([exit, Bun.sleep(2000)]);
  const log = JSON.parse(readFileSync(logPath, "utf8")) as NativeLog;
  return { events, log, exitCode };
}

const realTap: ScriptedEvent[] = [
  { message: WM_KEYDOWN, vkCode: VK.LCONTROL },
  { message: WM_KEYUP, vkCode: VK.LCONTROL },
];

describe("startWinKeyTap", () => {
  it("installs a low-level keyboard hook and reports the shortcut", async () => {
    const { events, log, exitCode } = await runTap({
      events: [
        ...realTap,
        { message: WM_KEYDOWN, vkCode: VK.RCONTROL, flags: 1 },
        { message: WM_KEYDOWN, vkCode: VK_A },
        { message: WM_KEYUP, vkCode: VK_A },
        { message: WM_KEYUP, vkCode: VK.RCONTROL, flags: 0x81 },
      ],
    });

    expect(events).toEqual([
      "ready",
      "command:true",
      "command:false",
      "command:true",
      "other",
      "command:false",
    ]);
    expect(log.loaded).toEqual(["user32.dll", "kernel32.dll"]);
    // WH_KEYBOARD_LL, our registered callback, all threads.
    expect(log.hookArgs).toEqual({ id: 13, sameCallback: true, threadId: 0 });
    expect(exitCode).toBe(0);
  });

  it("recovers from a key-up it never saw (Win+L)", async () => {
    const { events, log } = await runTap(
      {
        events: [
          { message: WM_KEYDOWN, vkCode: VK.LWIN },
          { message: WM_KEYDOWN, vkCode: VK_L },
          // Both go up on the lock screen, where the hook can't see them.
          { message: WM_KEYUP, vkCode: VK_L, unseen: true },
          { message: WM_KEYUP, vkCode: VK.LWIN, unseen: true },
          // Back from the lock screen, well past the missed-release gap.
          { message: WM_KEYDOWN, vkCode: VK_A, time: 20_000 },
          { message: WM_KEYUP, vkCode: VK_A, time: 20_100 },
          { message: WM_KEYDOWN, vkCode: VK_A, time: 20_200 },
          { message: WM_KEYDOWN, vkCode: VK.LWIN, time: 21_000 },
          { message: WM_KEYUP, vkCode: VK.LWIN, time: 21_080 },
        ],
      },
      { modifier: "command" }
    );
    expect(events).toEqual([
      "ready",
      "command:true",
      "other",
      // The first key after unlock reports the release we missed, as a
      // chord so it can't count as a tap.
      "other",
      "command:false",
      "command:true",
      "command:false",
    ]);
    // GetAsyncKeyState ran once: for the first key after the gap, while Win
    // looked held. L came straight after Win, so no query.
    expect(log.asyncQueries).toEqual([VK.LWIN]);
  });

  it("reports the missed release before a fresh press of the same key", async () => {
    const { events } = await runTap(
      {
        events: [
          { message: WM_KEYDOWN, vkCode: VK.LWIN },
          { message: WM_KEYUP, vkCode: VK.LWIN, unseen: true },
          { message: WM_KEYDOWN, vkCode: VK.LWIN, time: 20_000 },
          { message: WM_KEYDOWN, vkCode: VK.LWIN, time: 20_500 },
          { message: WM_KEYUP, vkCode: VK.LWIN, time: 20_600 },
        ],
      },
      { modifier: "command" }
    );
    // The second down is real auto-repeat and changes nothing.
    expect(events).toEqual([
      "ready",
      "command:true",
      "other",
      "command:false",
      "command:true",
      "command:false",
    ]);
  });

  it("ignores the repeats of a key another hook swallows", async () => {
    // The OS key state never goes down, so every repeat looks like a press
    // after a missed release unless the time since the last one counts.
    const repeats: ScriptedEvent[] = [];
    for (let at = 500; at <= 2000; at += 33) {
      repeats.push({
        message: WM_KEYDOWN,
        vkCode: VK.LCONTROL,
        swallowed: true,
        time: at,
      });
    }
    const { events, log } = await runTap({
      events: [
        { message: WM_KEYDOWN, vkCode: VK.LCONTROL, swallowed: true, time: 0 },
        ...repeats,
        { message: WM_KEYUP, vkCode: VK.LCONTROL, swallowed: true, time: 2010 },
      ],
    }, { settleMs: 800 });
    expect(events).toEqual(["ready", "command:true", "command:false"]);
    expect(log.asyncQueries).toEqual([]);
  });

  it("doesn't ask the OS for key state on plain taps and typing", async () => {
    const { log } = await runTap({
      events: [
        ...realTap,
        { message: WM_KEYDOWN, vkCode: VK_A },
        { message: WM_KEYUP, vkCode: VK_A },
      ],
    });
    expect(log.asyncQueries).toEqual([]);
  });

  it("passes every event on and never swallows a key", async () => {
    const scripted: ScriptedEvent[] = [
      ...realTap,
      { message: WM_KEYDOWN, vkCode: VK_A, flags: LLKHF_INJECTED },
      // nCode < 0 must go straight to CallNextHookEx.
      { message: WM_KEYDOWN, vkCode: VK.LCONTROL, nCode: -1 },
      // A bad event must not break the hook or the chain.
      { message: WM_KEYDOWN, vkCode: VK_A, decodeThrows: true },
      { message: WM_SYSKEYDOWN, vkCode: VK.LMENU },
      { message: WM_SYSKEYUP, vkCode: VK.LMENU },
    ];
    const { events, log } = await runTap({ events: scripted });

    expect(log.callNext).toHaveLength(scripted.length);
    expect(log.callNext.every((call) => call.sameHook)).toBe(true);
    expect(log.callNext.map((call) => call.nCode)).toEqual(
      scripted.map((event) => event.nCode ?? 0)
    );
    expect(log.callNext.map((call) => call.wParam)).toEqual(
      scripted.map((event) => event.message)
    );
    expect(log.returns).toEqual(scripted.map(() => NEXT_HOOK_RESULT));
    // The nCode < 0 Ctrl press was not read.
    expect(events).toEqual(["ready", "command:true", "command:false"]);
  });

  it("ignores injected events, so our own paste is not a tap", async () => {
    const { events } = await runTap({
      events: [
        { message: WM_KEYDOWN, vkCode: VK.CONTROL, flags: LLKHF_INJECTED },
        { message: WM_KEYDOWN, vkCode: VK.V, flags: LLKHF_INJECTED },
        { message: WM_KEYUP, vkCode: VK.V, flags: LLKHF_INJECTED },
        { message: WM_KEYUP, vkCode: VK.CONTROL, flags: LLKHF_INJECTED },
      ],
    });
    expect(events).toEqual(["ready"]);
  });

  it("can report the injected events it ignored", async () => {
    const { events } = await runTap(
      {
        events: [
          { message: WM_KEYDOWN, vkCode: VK.LCONTROL, flags: LLKHF_INJECTED },
          { message: WM_KEYDOWN, vkCode: VK_A, flags: LLKHF_INJECTED },
          { message: WM_KEYUP, vkCode: VK.LCONTROL, flags: LLKHF_INJECTED },
        ],
      },
      { testing: { onInjectedKey: () => {} } }
    );
    expect(events).toEqual([
      "ready",
      `injected:${VK.LCONTROL}:true`,
      "injected:0:true",
      `injected:${VK.LCONTROL}:false`,
    ]);
  });

  it("can treat injected events as real for the smoke test", async () => {
    const { events } = await runTap(
      {
        events: [
          { message: WM_KEYDOWN, vkCode: VK.LWIN, flags: LLKHF_INJECTED },
          { message: WM_KEYUP, vkCode: VK.LWIN, flags: LLKHF_INJECTED },
        ],
      },
      { modifier: "command", testing: { includeInjected: true } }
    );
    expect(events).toEqual(["ready", "command:true", "command:false"]);
  });

  it("times each hook call for the smoke test, without changing its result", async () => {
    let timings: WinHookTimings | null = null;
    const scripted: ScriptedEvent[] = [
      ...realTap,
      { message: WM_KEYDOWN, vkCode: VK.LCONTROL, nCode: -1 },
      { message: WM_KEYDOWN, vkCode: VK_A },
    ];
    const { events, log } = await runTap(
      { events: scripted },
      {
        testing: {
          onHookTimings: (value) => {
            timings = value;
          },
        },
      }
    );
    expect(events).toEqual(["ready", "command:true", "command:false"]);
    expect(log.returns).toEqual(scripted.map(() => NEXT_HOOK_RESULT));
    const recorded = timings as WinHookTimings | null;
    expect(recorded).not.toBeNull();
    // The nCode < 0 call is passed on but not timed.
    expect(recorded!.callbackMs).toHaveLength(3);
    expect(recorded!.callbackMs.every((ms) => ms >= 0 && ms < 1000)).toBe(true);
    expect(recorded!.deliveryMs).toEqual([5, 5, 5]);
    expect(recorded!.startedAtMs).toHaveLength(3);
    expect(recorded!.dropped).toBe(0);
  });

  it("doesn't time or load GetTickCount in the app", async () => {
    const { log } = await runTap({ events: realTap });
    expect(log.loaded).toEqual(["user32.dll", "kernel32.dll"]);
  });

  it("unhooks, ends the pump and unregisters the callbacks on stop", async () => {
    const { log, exitCode } = await runTap({ events: realTap });
    expect(log.unhooked).toBe(true);
    expect(log.unregistered).toEqual([77, 78]);
    expect(exitCode).toBe(0);
  });

  it("fails as unavailable when the hook can't be installed", async () => {
    const { events, log } = await runTap({ events: [], hookFails: true });
    expect(events).toEqual(["failed:DictationTapUnavailable"]);
    expect(log.unregistered).toEqual([77]);
    expect(log.unhooked).toBeNull();
  });

  it("fails as unavailable when user32 can't be loaded", async () => {
    const { events } = await runTap({ events: [], loadThrows: true });
    expect(events).toEqual(["failed:DictationTapUnavailable"]);
  });

  it("is unavailable off Windows", async () => {
    if (process.platform === "win32") return;
    const failures: unknown[] = [];
    const stop = startWinKeyTap({
      onCommandFlag: () => {},
      onOtherKeyDown: () => {},
      onFailed: (error) => failures.push(error),
    });
    await Bun.sleep(0);
    stop();
    expect(failures).toHaveLength(1);
    expect(failures[0]).toBeInstanceOf(DictationTapUnavailable);
  });
});

describe("createWinHookWatchdog", () => {
  const STEP = WIN_HOOK_WATCHDOG_INTERVAL_MS;

  function setup(targetVks: number[] = [VK.CONTROL, VK.LCONTROL, VK.RCONTROL]) {
    const clock = { now: 0 };
    const down = new Set<number>();
    let deaths = 0;
    const watchdog = createWinHookWatchdog(
      targetVks,
      { isKeyDown: (vk) => down.has(vk), now: () => clock.now },
      () => {
        deaths += 1;
      }
    );
    /** Samples on schedule for this long; true if any sample restarted. */
    const run = (ms: number): boolean => {
      let restarted = false;
      for (let t = 0; t < ms; t += STEP) {
        clock.now += STEP;
        if (watchdog.check()) restarted = true;
      }
      return restarted;
    };
    return { clock, down, watchdog, run, deaths: () => deaths };
  }

  it("does nothing while the key is up", () => {
    const { run, deaths } = setup();
    expect(run(60_000)).toBe(false);
    expect(deaths()).toBe(0);
  });

  it("leaves a long hold alone when the hook saw the press", () => {
    const { down, watchdog, run, deaths } = setup();
    run(STEP);
    down.add(VK.LCONTROL);
    watchdog.sawKey(true);
    expect(run(30_000)).toBe(false);
    expect(deaths()).toBe(0);
  });

  it("restarts when its own samples see the key held, unheard, for long enough", () => {
    const { down, run, deaths } = setup();
    run(10_000);
    down.add(VK.RCONTROL);
    // The first sample starts the clock; quiet for less than the limit is fine.
    expect(run(WIN_HOOK_SILENT_MS)).toBe(false);
    expect(run(STEP)).toBe(true);
    expect(deaths()).toBe(1);
  });

  it("never acts on the first sample of a press, however long the hook was idle", () => {
    const { down, watchdog, run, deaths } = setup();
    run(10 * 60_000);
    down.add(VK.LCONTROL);
    expect(run(STEP)).toBe(false);
    // The hook's "down" arrives before the next sample: a healthy hook.
    watchdog.sawKey(true);
    expect(run(10_000)).toBe(false);
    expect(deaths()).toBe(0);
  });

  it("doesn't judge on a late sample after the main thread stalled", () => {
    const { clock, down, watchdog, run, deaths } = setup();
    run(10_000);
    down.add(VK.LCONTROL);
    run(STEP);
    // A 3 s stall: the timer runs before the hook's queued "down".
    clock.now += 3000;
    expect(watchdog.check()).toBe(false);
    watchdog.sawKey(true);
    expect(run(10_000)).toBe(false);
    expect(deaths()).toBe(0);
  });

  it("restarts once, then waits for the new hook or a backoff, across holds", () => {
    const { down, watchdog, run, deaths } = setup();
    down.add(VK.LCONTROL);
    expect(run(2 * STEP + WIN_HOOK_SILENT_MS)).toBe(true);
    watchdog.reset();
    // An elevated app in front: the new hook can't see the key either.
    for (let hold = 0; hold < 5; hold += 1) {
      down.clear();
      run(2000);
      down.add(VK.LCONTROL);
      expect(run(3000)).toBe(false);
    }
    expect(deaths()).toBe(1);
    // A hook that reports the key resets the wait: a later death recovers.
    down.clear();
    run(2000);
    watchdog.sawKey(true);
    watchdog.sawKey(false);
    down.add(VK.LCONTROL);
    expect(run(3000)).toBe(true);
    expect(deaths()).toBe(2);
  });

  it("recovers from a second death even if the key was never seen in between", () => {
    const { down, watchdog, run, deaths } = setup();
    down.add(VK.LCONTROL);
    expect(run(3000)).toBe(true);
    watchdog.reset();
    down.clear();
    // The user types for a while without the shortcut; the new hook dies.
    run(WIN_HOOK_RETRY_FIRST_MS);
    down.add(VK.LCONTROL);
    expect(run(3000)).toBe(true);
    expect(deaths()).toBe(2);
    // The next wait is longer.
    watchdog.reset();
    down.clear();
    run(WIN_HOOK_RETRY_FIRST_MS);
    down.add(VK.LCONTROL);
    expect(run(3000)).toBe(false);
    down.clear();
    run(WIN_HOOK_RETRY_FIRST_MS);
    down.add(VK.LCONTROL);
    expect(run(3000)).toBe(true);
    expect(deaths()).toBe(3);
  });

  it("catches a hook that died with the key down once the key is pressed again", () => {
    const { down, watchdog, run, deaths } = setup();
    watchdog.sawKey(true);
    // The hook is removed; the release never arrives.
    run(3000);
    down.add(VK.LCONTROL);
    expect(run(3000)).toBe(true);
    expect(deaths()).toBe(1);
  });

  it("ignores AltGr's fake left Ctrl", () => {
    const { down, run, deaths } = setup();
    run(10_000);
    down.add(VK.RMENU);
    down.add(VK.LCONTROL);
    expect(run(10_000)).toBe(false);
    // A real right Ctrl with right Alt still counts.
    down.add(VK.RCONTROL);
    expect(run(3000)).toBe(true);
    expect(deaths()).toBe(1);
  });

  it("treats a failing key-state probe as key up", () => {
    let deaths = 0;
    const clock = { now: 0 };
    const watchdog = createWinHookWatchdog(
      [VK.LCONTROL],
      {
        isKeyDown: () => {
          throw new Error("GetAsyncKeyState failed");
        },
        now: () => clock.now,
      },
      () => {
        deaths += 1;
      }
    );
    for (let i = 0; i < 20; i += 1) {
      clock.now += STEP;
      expect(watchdog.check()).toBe(false);
    }
    expect(deaths).toBe(0);
  });
});

describe("startWinKeyTap watchdog", () => {
  async function waitUntil(done: () => boolean, ms = 5000): Promise<void> {
    const deadline = Date.now() + ms;
    while (!done() && Date.now() < deadline) await Bun.sleep(5);
  }

  it("restarts a silently removed hook, keeps the callbacks, and stops its timer", async () => {
    const { koffiPath } = writeFakeKoffi({ events: realTap });
    const events: Recorded[] = [];
    const exits: number[] = [];
    const clock = { now: 0 };
    let keyDown = false;
    let tick: (() => void) | null = null;
    let intervalMs = 0;
    const cleared: unknown[] = [];
    const warn = console.warn;
    const warnings: unknown[][] = [];
    console.warn = (...args: unknown[]) => {
      warnings.push(args);
    };

    try {
      const stop = startWinKeyTap(
        {
          onReady: () => events.push("ready"),
          onCommandFlag: (down) => events.push(`command:${down}`),
          onOtherKeyDown: () => events.push("other"),
          onFailed: (error) => events.push(`failed:${error.name}`),
        },
        "control",
        {
          koffiPath,
          onExit: (code) => exits.push(code),
          watchdog: {
            isKeyDown: (vk) => keyDown && vk === VK.LCONTROL,
            now: () => clock.now,
            setInterval: (callback, ms) => {
              tick = callback;
              intervalMs = ms;
              return "watchdog-timer";
            },
            clearInterval: (handle) => {
              cleared.push(handle);
            },
          },
        }
      );
      expect(intervalMs).toBe(WIN_HOOK_WATCHDOG_INTERVAL_MS);

      await waitUntil(() => events.length >= 3);
      expect(events).toEqual(["ready", "command:true", "command:false"]);

      // The key is held, and the watchdog's own samples see it for longer
      // than the limit while the hook says nothing.
      keyDown = true;
      for (let i = 0; i < 4; i += 1) {
        clock.now += WIN_HOOK_WATCHDOG_INTERVAL_MS;
        tick!();
        expect(exits).toEqual([]);
      }
      clock.now += WIN_HOOK_WATCHDOG_INTERVAL_MS;
      tick!();
      await waitUntil(() => events.length >= 5 && exits.length >= 1);
      // The old worker is gone; the new hook reports to the same callbacks,
      // and the caller doesn't hear "ready" twice.
      expect(exits).toEqual([0]);
      expect(events).toEqual([
        "ready",
        "command:true",
        "command:false",
        "command:true",
        "command:false",
      ]);
      expect(
        warnings.filter((args) => String(args[0]).includes("restarting"))
      ).toHaveLength(1);

      stop();
      expect(cleared).toEqual(["watchdog-timer"]);
      await waitUntil(() => exits.length >= 2);
      expect(exits).toEqual([0, 0]);
      expect(events.some((event) => event.startsWith("failed:"))).toBe(false);
    } finally {
      console.warn = warn;
    }
  });
});
