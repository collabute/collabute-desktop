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
  /** Goes to the WH_MOUSE_LL hook instead (message is a WM_ mouse message). */
  mouse?: boolean;
  /** Held back until the keyboard hook has been installed this many times. */
  afterInstall?: number;
}

interface Scenario {
  events: ScriptedEvent[];
  hookFails?: boolean;
  mouseHookFails?: boolean;
  loadThrows?: boolean;
  /** Installing the keyboard (or mouse) hook a second time fails. */
  rehookFails?: boolean;
  rehookMouseFails?: boolean;
  /** koffi.register throws for the mouse callback. */
  mouseRegisterThrows?: boolean;
  /** The first this many mouse installs fail; later ones succeed. */
  mouseFailCount?: number;
  /**
   * What GetLastInputInfo reports (GetTickCount is 1005): "now", or a raw
   * tick. Unset: the call fails, so the watchdog has nothing to go on.
   */
  lastInputTick?: "now" | number;
  /**
   * Keys and mouse buttons that stay physically down, with no hook call.
   * Virtual-key codes, including 0x01 for the left button.
   */
  physicalDown?: number[];
  /** After the scripted events, every pump is a mouse move the mouse hook sees. */
  liveMouseMove?: boolean;
  /** After the scripted events, every pump is a key-down the keyboard hook sees. */
  liveKey?: number;
}

interface NativeLog {
  loaded: string[];
  hookArgs: { id: number; sameCallback: boolean; threadId: number } | null;
  mouseHookArgs: { id: number; sameCallback: boolean; threadId: number } | null;
  callNext: { sameHook: boolean; nCode: number; wParam: number }[];
  mouseCallNext: { sameHook: boolean; nCode: number; wParam: number }[];
  returns: unknown[];
  unhooked: boolean | null;
  mouseUnhooked: boolean | null;
  unregistered: unknown[];
  asyncQueries: number[];
  keyboardInstalls: number;
  mouseInstalls: number;
  lastInputReads: number;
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
const MOUSE_CALLBACK_ID = 78;
const HOOK = 0xabcn;
const MOUSE_HOOK = 0xabdn;
const log = { loaded: [], hookArgs: null, mouseHookArgs: null, callNext: [], mouseCallNext: [], returns: [], unhooked: null, mouseUnhooked: null, unregistered: [], asyncQueries: [], probeQueries: [], keyboardInstalls: 0, mouseInstalls: 0, lastInputReads: 0 };
let inHook = false;
// Each install gets its own handle; the latest of each kind is current.
let keyboardHandle = null;
let mouseHandle = null;
const mouseHandles = new Set();
const flush = () => fs.writeFileSync(logPath, JSON.stringify(log));
flush();
const queue = scenario.events.slice();
const pointers = new Map();
let nextPointer = 0x1000n;
// Registered in order: the keyboard callback, then the mouse one.
const callbacks = new Map();
let callback = null;
let mouseCallback = null;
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
    if (id === 14) {
      log.mouseInstalls += 1;
      log.mouseHookArgs = { id, sameCallback: cb === MOUSE_CALLBACK_ID, threadId };
      flush();
      if (scenario.mouseHookFails) return null;
      if (scenario.mouseFailCount && log.mouseInstalls <= scenario.mouseFailCount) return null;
      if (scenario.rehookMouseFails && log.mouseInstalls > 1) return null;
      mouseCallback = callbacks.get(cb);
      mouseHandle = MOUSE_HOOK + BigInt(log.mouseInstalls - 1) * 0x1000n;
      mouseHandles.add(mouseHandle);
      return mouseHandle;
    }
    log.keyboardInstalls += 1;
    log.hookArgs = { id, sameCallback: cb === CALLBACK_ID, threadId };
    flush();
    if (scenario.hookFails) return null;
    if (scenario.rehookFails && log.keyboardInstalls > 1) return null;
    callback = callbacks.get(cb);
    keyboardHandle = HOOK + BigInt(log.keyboardInstalls - 1) * 0x1000n;
    return keyboardHandle;
  },
  CallNextHookEx(hook, nCode, wParam) {
    if (mouseHandles.has(hook)) {
      log.mouseCallNext.push({ sameHook: hook === mouseHandle, nCode, wParam });
    } else {
      log.callNext.push({ sameHook: hook === keyboardHandle, nCode, wParam });
    }
    return ${NEXT_HOOK_RESULT};
  },
  UnhookWindowsHookEx(hook) {
    // True once the current hook of that kind is removed.
    if (mouseHandles.has(hook)) log.mouseUnhooked = hook === mouseHandle;
    else log.unhooked = hook === keyboardHandle;
    flush();
    return 1;
  },
  GetLastInputInfo(info) {
    if (scenario.lastInputTick === undefined) return 0;
    log.lastInputReads += 1;
    info.dwTime = scenario.lastInputTick === "now" ? 1005 : scenario.lastInputTick;
    return 1;
  },
  MsgWaitForMultipleObjectsEx() {
    Atomics.wait(nap, 0, 0, 2);
    return 0;
  },
  PeekMessageW() {
    if (queue[0] && (queue[0].afterInstall ?? 0) > log.keyboardInstalls) return 0;
    // One event per pump, so a down and its up are two samples. An unseen
    // event only changes the OS key state: the hook never hears it.
    const next = queue.shift();
    if (next && next.unseen) {
      applyToOs(next);
      flush();
      return 0;
    }
    let event = next;
    if (!event && scenario.liveMouseMove && mouseCallback) {
      event = { message: 0x0200, vkCode: 0, mouse: true, nCode: 0 };
    } else if (!event && scenario.liveKey) {
      event = { message: 0x100, vkCode: scenario.liveKey, nCode: 0 };
    }
    if (event && event.mouse) {
      // A mouse hook that failed to install gets nothing.
      if (mouseCallback) {
        const pointer = nextPointer++;
        pointers.set(pointer, event);
        inHook = true;
        try { mouseCallback(event.nCode ?? 0, event.message, pointer); }
        finally { inHook = false; }
        flush();
      }
    } else if (event) {
      const pointer = nextPointer++;
      pointers.set(pointer, event);
      inHook = true;
      try { log.returns.push(callback(event.nCode ?? 0, event.message, pointer)); }
      finally { inHook = false; }
      applyToOs(event);
      flush();
    }
    return 0;
  },
  GetAsyncKeyState(vk) {
    // Queries from inside a hook callback are the hot path. The dead-hook
    // probe runs between pumps and is counted apart, so a plain tap can
    // still prove the callback itself asked for nothing.
    if (inHook) log.asyncQueries.push(vk);
    else log.probeQueries.push(vk);
    const held = osDown.has(vk) || (scenario.physicalDown || []).indexOf(vk) !== -1;
    return held ? -32768 : 0;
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
    if (callbacks.size === 1 && scenario.mouseRegisterThrows) {
      throw new Error("no more callback slots");
    }
    const id = callbacks.size === 0 ? CALLBACK_ID : MOUSE_CALLBACK_ID;
    callbacks.set(id, fn);
    return id;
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

  describe("the watchdog (a hook Windows removed without a word)", () => {
    const fast = {
      checkMs: 20,
      staleMs: 50,
      minReinstallMs: 60_000,
      reinstallAttempts: 3,
    };
    /** Retries every 100 ms, for the reinstalls that fail. */
    const retrying = { ...fast, minReinstallMs: 100 };
    // GetTickCount is 1005 in the fake: input ten million ms ago, wrapped.
    const longAgo = (1005 - 10_000_000) >>> 0;

    it("leaves the hooks alone while they see the input", async () => {
      const rehooks: boolean[] = [];
      const { events, log } = await runTap(
        { events: realTap, lastInputTick: longAgo },
        {
          testing: { watchdog: fast, onRehook: (mouse) => rehooks.push(mouse) },
          settleMs: 300,
        }
      );
      expect(events).toEqual(["ready", "command:true", "command:false"]);
      expect(log.lastInputReads).toBeGreaterThan(0);
      expect(rehooks).toEqual([]);
      expect(log.keyboardInstalls).toBe(1);
    });

    it("reinstalls both hooks once input goes by unseen, and the tap still works", async () => {
      const rehooks: boolean[] = [];
      const { events, log, exitCode } = await runTap(
        {
          events: realTap.map((event) => ({ ...event, afterInstall: 2 })),
          lastInputTick: "now",
        },
        {
          testing: { watchdog: fast, onRehook: (mouse) => rehooks.push(mouse) },
          settleMs: 400,
        }
      );
      // Not a failure, and only once in minReinstallMs though it stays stale.
      expect(events).toEqual(["ready", "command:true", "command:false"]);
      expect(rehooks).toEqual([true]);
      expect(log.keyboardInstalls).toBe(2);
      expect(log.mouseInstalls).toBe(2);
      // The new hooks pass events on, and are the ones removed at the end.
      expect(log.callNext.every((call) => call.sameHook)).toBe(true);
      expect(log.unhooked).toBe(true);
      expect(log.mouseUnhooked).toBe(true);
      expect(log.unregistered).toEqual([77, 78]);
      expect(exitCode).toBe(0);
    });

    it("does nothing when the last input can't be read", async () => {
      const rehooks: boolean[] = [];
      const { log } = await runTap(
        { events: [] },
        {
          testing: { watchdog: fast, onRehook: (mouse) => rehooks.push(mouse) },
          settleMs: 300,
        }
      );
      expect(rehooks).toEqual([]);
      expect(log.keyboardInstalls).toBe(1);
    });

    it("keeps the old hooks when a reinstall fails, and they still work", async () => {
      const failures: number[] = [];
      const { events, log, exitCode } = await runTap(
        {
          // Sent once the reinstall has been tried (and failed).
          events: realTap.map((event) => ({ ...event, afterInstall: 2 })),
          lastInputTick: "now",
          rehookFails: true,
        },
        {
          testing: {
            watchdog: fast,
            onRehookFailed: (count) => failures.push(count),
          },
          settleMs: 300,
        }
      );
      expect(events).toEqual(["ready", "command:true", "command:false"]);
      expect(failures).toEqual([1]);
      expect(log.keyboardInstalls).toBe(2);
      // The old hook passed them on, and is the one removed at the end.
      expect(log.callNext.length).toBeGreaterThan(0);
      expect(log.callNext.every((call) => call.sameHook)).toBe(true);
      expect(log.unhooked).toBe(true);
      expect(log.mouseUnhooked).toBe(true);
      expect(log.unregistered).toEqual([77, 78]);
      expect(exitCode).toBe(0);
    });

    it("tries a failed reinstall again after minReinstallMs, and reports failed only after reinstallAttempts in a row", async () => {
      const failures: number[] = [];
      const { events, log, exitCode } = await runTap(
        { events: [], lastInputTick: "now", rehookFails: true },
        {
          testing: {
            watchdog: retrying,
            onRehookFailed: (count) => failures.push(count),
          },
          settleMs: 900,
        }
      );
      expect(failures).toEqual([1, 2]);
      expect(events).toEqual(["ready", "failed:DictationTapUnavailable"]);
      // The first install, then three tries; none after the failure.
      expect(log.keyboardInstalls).toBe(4);
      // The old hooks are still removed as the worker ends.
      expect(log.unhooked).toBe(true);
      expect(log.unregistered).toEqual([77, 78]);
      expect(exitCode).toBe(0);
    });

    it("starts the count again when the old hook is called between failed reinstalls", async () => {
      const failures: number[] = [];
      const { events, log } = await runTap(
        {
          // A tap after the first and after the second failed reinstall.
          events: [
            ...realTap.map((event) => ({ ...event, afterInstall: 2 })),
            ...realTap.map((event) => ({ ...event, afterInstall: 3 })),
          ],
          lastInputTick: "now",
          rehookFails: true,
        },
        {
          testing: {
            watchdog: retrying,
            onRehookFailed: (count) => failures.push(count),
          },
          settleMs: 1300,
        }
      );
      expect(failures).toEqual([1, 1, 1, 2]);
      expect(events).toEqual([
        "ready",
        "command:true",
        "command:false",
        "command:true",
        "command:false",
        "failed:DictationTapUnavailable",
      ]);
      expect(log.keyboardInstalls).toBe(6);
    });

    it("doesn't start the count again for mouse events: a dead keyboard hook is still reported", async () => {
      const WM_LBUTTONDOWN = 0x0201;
      const click = (afterInstall: number): ScriptedEvent => ({
        message: WM_LBUTTONDOWN,
        vkCode: 0,
        mouse: true,
        afterInstall,
      });
      const failures: number[] = [];
      const { events, log } = await runTap(
        {
          // The mouse hook still works between the failed reinstalls; the
          // keyboard hook never sees the key that is physically down.
          events: [click(2), click(3)],
          lastInputTick: "now",
          rehookFails: true,
          physicalDown: [VK.LCONTROL],
        },
        {
          testing: {
            watchdog: retrying,
            onRehookFailed: (count) => failures.push(count),
          },
          settleMs: 900,
        }
      );
      // Both clicks reached the (old) mouse hook...
      expect(log.mouseCallNext).toHaveLength(2);
      // ...and still the third failed reinstall in a row is reported.
      expect(failures).toEqual([1, 2]);
      expect(events).toEqual(["ready", "failed:DictationTapUnavailable"]);
      expect(log.keyboardInstalls).toBe(4);
    });

    it("says no new mouse hook went in when only the keyboard one did", async () => {
      const rehooks: boolean[] = [];
      const { events, log } = await runTap(
        { events: [], lastInputTick: "now", rehookMouseFails: true },
        {
          testing: { watchdog: fast, onRehook: (mouse) => rehooks.push(mouse) },
          settleMs: 300,
        }
      );
      expect(events).toEqual(["ready"]);
      expect(rehooks).toEqual([false]);
      expect(log.mouseInstalls).toBe(2);
      // The old mouse hook was kept, and is the one removed at the end.
      expect(log.mouseUnhooked).toBe(true);
    });

    it("logs one line per stretch of reinstalls with no hook call between", async () => {
      const rehooks: { mouse: boolean; repeat: boolean }[] = [];
      const logged: string[] = [];
      const original = console.log;
      console.log = (...args: unknown[]) => {
        logged.push(args.map(String).join(" "));
      };
      try {
        await runTap(
          { events: [], lastInputTick: "now" },
          {
            testing: {
              watchdog: retrying,
              onRehook: (mouse, repeat) => rehooks.push({ mouse, repeat }),
            },
            settleMs: 500,
          }
        );
      } finally {
        console.log = original;
      }
      expect(rehooks.length).toBeGreaterThanOrEqual(2);
      expect(rehooks.map((rehook) => rehook.repeat)).toEqual([
        false,
        ...rehooks.slice(1).map(() => true),
      ]);
      expect(
        logged.filter((line) => line.includes("Reinstalled the keyboard hook"))
      ).toHaveLength(1);
    });

    it("can be told to reinstall now (smoke test), and a double-tap still comes through", async () => {
      let rehook: () => void = () => {};
      const rehooks: boolean[] = [];
      const { events, log } = await runTap(
        {
          events: [...realTap, ...realTap].map((event) => ({
            ...event,
            afterInstall: 2,
          })),
        },
        {
          testing: {
            exposeRehook: (run) => {
              rehook = run;
            },
            // Ready: ask for the reinstall straight away.
            onMouseHook: () => rehook(),
            onRehook: (mouse) => rehooks.push(mouse),
          },
          settleMs: 300,
        }
      );
      expect(rehooks).toEqual([true]);
      expect(log.keyboardInstalls).toBe(2);
      expect(events).toEqual([
        "ready",
        "command:true",
        "command:false",
        "command:true",
        "command:false",
      ]);
    });

    it("leaves a held shortcut alone when the keyboard hook reported it", async () => {
      const rehooks: boolean[] = [];
      const { log } = await runTap(
        {
          // Down, and still down: one report covers the whole hold.
          events: [{ message: WM_KEYDOWN, vkCode: VK.LCONTROL }],
          lastInputTick: longAgo,
        },
        {
          testing: { watchdog: fast, onRehook: (mouse) => rehooks.push(mouse) },
          settleMs: 250,
        }
      );
      expect(rehooks).toEqual([]);
      expect(log.keyboardInstalls).toBe(1);
      expect(log.mouseInstalls).toBe(1);
    });

    it("reinstalls when a short tap ends without the keyboard hook reporting it", async () => {
      const rehooks: boolean[] = [];
      const { events, log } = await runTap(
        {
          // Down and up on successive pumps, never delivered. Gone before the
          // hold sample. Mouse moves keep the other clock fresh, so only the
          // tap itself can ask for the reinstall.
          events: [
            { message: WM_KEYDOWN, vkCode: VK.LCONTROL, unseen: true },
            { message: WM_KEYUP, vkCode: VK.LCONTROL, unseen: true },
          ],
          lastInputTick: "now",
          liveMouseMove: true,
        },
        {
          testing: { watchdog: fast, onRehook: (mouse) => rehooks.push(mouse) },
          settleMs: 250,
        }
      );
      expect(events).toEqual(["ready"]);
      expect(rehooks).toEqual([true]);
      expect(log.keyboardInstalls).toBe(2);
      expect(log.mouseInstalls).toBe(2);
    });

    it("reinstalls a dead keyboard hook while the mouse hook is still seeing moves", async () => {
      const rehooks: boolean[] = [];
      const { events, log } = await runTap(
        {
          events: [],
          // Input is fresh, and the mouse hook keeps being called, so the
          // shared stale check has nothing to go on. The key is down anyway.
          lastInputTick: "now",
          liveMouseMove: true,
          physicalDown: [VK.LCONTROL],
        },
        {
          testing: { watchdog: fast, onRehook: (mouse) => rehooks.push(mouse) },
          settleMs: 250,
        }
      );
      expect(events).toEqual(["ready"]);
      expect(rehooks).toEqual([true]);
      expect(log.keyboardInstalls).toBe(2);
      expect(log.mouseInstalls).toBe(2);
      expect(log.mouseCallNext.length).toBeGreaterThan(0);
    });

    it("reinstalls a dead mouse hook while the keyboard hook is still seeing the shortcut", async () => {
      const rehooks: boolean[] = [];
      const { log } = await runTap(
        {
          events: [],
          lastInputTick: "now",
          liveKey: VK.LCONTROL,
          physicalDown: [0x01],
        },
        {
          testing: { watchdog: fast, onRehook: (mouse) => rehooks.push(mouse) },
          settleMs: 250,
        }
      );
      expect(rehooks).toEqual([true]);
      expect(log.keyboardInstalls).toBe(2);
      expect(log.mouseInstalls).toBe(2);
    });

    it("tries a failed mouse install again without reporting the shortcut failed", async () => {
      const rehooks: boolean[] = [];
      const { events, log } = await runTap(
        { events: [], mouseFailCount: 1 },
        {
          testing: {
            watchdog: retrying,
            onRehook: (mouse) => rehooks.push(mouse),
          },
          settleMs: 400,
        }
      );
      expect(events).toEqual(["ready"]);
      expect(rehooks).toEqual([true]);
      expect(log.mouseInstalls).toBe(2);
      expect(log.unregistered).toEqual([77, 78]);
    });

    it("keeps retrying a mouse install that never succeeds, and the keyboard hook stays", async () => {
      const rehooks: boolean[] = [];
      const { events, log } = await runTap(
        { events: [], mouseHookFails: true },
        {
          testing: {
            watchdog: retrying,
            onRehook: (mouse) => rehooks.push(mouse),
          },
          settleMs: 450,
        }
      );
      expect(events).toEqual(["ready"]);
      expect(rehooks.length).toBeGreaterThanOrEqual(2);
      expect(rehooks.every((mouse) => mouse === false)).toBe(true);
      expect(log.mouseInstalls).toBeGreaterThanOrEqual(3);
      expect(log.keyboardInstalls).toBe(1);
      expect(log.unregistered).toEqual([77, 78]);
    });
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
          holdWatchdog: {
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
