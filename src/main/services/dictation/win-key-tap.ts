import { Worker } from "node:worker_threads";
import type { DictationModifier } from "../../../shared/dictation-shortcut";
import { resolveKoffiModulePath } from "./load-koffi";
import {
  type CommandTapHandlers,
  DictationTapPermissionDenied,
  DictationTapUnavailable,
} from "./mac-command-tap";
import {
  createWinKeyState,
  forwardWinTapSignal,
  VK,
  WIN_ALL_MODIFIER_VKS,
  WIN_MISSED_RELEASE_GAP_MS,
  WIN_MODIFIER_VKS,
  type WinKeyStateConfig,
} from "./win-input";
import { loadWinUser32 } from "./win-user32";

/**
 * Test hooks for the Windows smoke test and unit tests. The app never passes
 * these: real taps always ignore injected input, so our own Ctrl+V can't
 * count as a tap.
 */
export interface WinKeyTapTesting {
  /** Treat injected input as real, so SendInput can drive the tap. */
  includeInjected?: boolean;
  /** Called for each injected event the tap ignored (modifier codes only). */
  onInjectedKey?: (key: { vkCode: number; down: boolean }) => void;
  /** Called when the hook thread has unhooked and exited. */
  onExit?: (code: number) => void;
  /** Load this Koffi module instead of the real one (unit tests). */
  koffiPath?: string;
  /**
   * Time every hook call and report them once the hook is gone (smoke test).
   * Windows silently removes a low-level hook that is too slow to return.
   */
  onHookTimings?: (timings: WinHookTimings) => void;
  /** Called once the hooks are in: whether the mouse hook installed too. */
  onMouseHook?: (installed: boolean) => void;
  /**
   * Run the hook watchdog with these stand-ins (unit tests). Without it the
   * watchdog runs only on Windows with the real tap, never with a fake Koffi.
   */
  watchdog?: WinHookWatchdogDeps;
}

/**
 * How often the watchdog compares the physical key with what the hook saw.
 * GetAsyncKeyState costs next to nothing, and sampling often makes the
 * silence threshold below the real one.
 */
export const WIN_HOOK_WATCHDOG_INTERVAL_MS = 500;
/** How long the hook may stay quiet about a key that is physically down. */
export const WIN_HOOK_SILENT_MS = 1500;
/** A sample this late means the main thread stalled; don't judge on it. */
export const WIN_HOOK_STALL_MS = WIN_HOOK_WATCHDOG_INTERVAL_MS + 1000;
/**
 * After a restart, how long to wait for the new hook to report the key
 * before another restart is allowed; doubles each time, up to the cap, and
 * resets once a hook reports the key.
 */
export const WIN_HOOK_RETRY_FIRST_MS = 60_000;
export const WIN_HOOK_RETRY_MAX_MS = 10 * 60_000;

/** Everything the watchdog touches, so tests can drive it without Windows. */
export interface WinHookWatchdogDeps {
  /** GetAsyncKeyState: is this virtual key physically down right now? */
  isKeyDown: (vk: number) => boolean;
  now?: () => number;
  setInterval?: (callback: () => void, ms: number) => unknown;
  clearInterval?: (handle: unknown) => void;
}

export interface WinHookWatchdog {
  /** The hook reported the dictation key going down or up. */
  sawKey: (down: boolean) => void;
  /** A fresh hook is in: forget what the old one saw. */
  reset: () => void;
  /** Compares once; true when it asked for a restart. */
  check: () => boolean;
}

/**
 * Windows silently removes a low-level hook whose callback takes too long.
 * The worker keeps pumping, so nothing reports it and the shortcut is dead
 * until the app restarts. The watchdog notices the dictation key held down
 * for WIN_HOOK_SILENT_MS, by its own samples, while the hook has said
 * nothing since the press began, and asks for a restart.
 *
 * - It never acts on its first sample of a press, nor on a sample that came
 *   late: the watchdog runs on the thread it judges, and after a stall its
 *   timer can run before the hook's queued "down".
 * - After a restart it waits for the new hook to report the key before it
 *   restarts again, so a key the hook can't see (an elevated app in front,
 *   an injected remap) doesn't cost a restart per hold. That wait expires
 *   on a backoff (1 min, doubling to 10 min), so a hook that dies again
 *   before the key is next used still recovers.
 * - AltGr sends a fake left Ctrl the hook deliberately ignores; with right
 *   Alt down and right Ctrl up, a Ctrl reading proves nothing.
 */
export function createWinHookWatchdog(
  targetVks: readonly number[],
  deps: Pick<WinHookWatchdogDeps, "isKeyDown" | "now">,
  onDead: () => void
): WinHookWatchdog {
  const now = deps.now ?? Date.now;
  let lastSeenAt = now();
  let lastCheckAt: number | null = null;
  let hookHeld = false;
  /** When the watchdog first sampled the current press; null while up. */
  let downSince: number | null = null;
  /** Until when a restart waits for the new hook to report the key. */
  let retryAfter = 0;
  let retryDelay = WIN_HOOK_RETRY_FIRST_MS;
  const watchesLeftControl = targetVks.includes(VK.LCONTROL);

  const keyDown = (vk: number): boolean => {
    try {
      return deps.isKeyDown(vk);
    } catch {
      return false;
    }
  };
  const physicallyDown = (): boolean => {
    if (
      watchesLeftControl &&
      keyDown(VK.RMENU) &&
      !keyDown(VK.RCONTROL)
    ) {
      // AltGr: its left Ctrl is synthetic and the hook ignores it on purpose.
      return false;
    }
    return targetVks.some((vk) => keyDown(vk));
  };

  return {
    sawKey(down) {
      lastSeenAt = now();
      hookHeld = down;
      retryAfter = 0;
      retryDelay = WIN_HOOK_RETRY_FIRST_MS;
    },
    reset() {
      lastSeenAt = now();
      hookHeld = false;
    },
    check() {
      const at = now();
      const late = lastCheckAt !== null && at - lastCheckAt > WIN_HOOK_STALL_MS;
      lastCheckAt = at;
      if (!physicallyDown()) {
        downSince = null;
        // The hook missed a release (the secure desktop, or it died while
        // the key was down); judge the next press afresh.
        if (at - lastSeenAt > WIN_HOOK_SILENT_MS) hookHeld = false;
        return false;
      }
      if (downSince === null || late) {
        // A first sample, or one after a stall: start the clock again.
        downSince = at;
        return false;
      }
      const heardThisPress = lastSeenAt >= downSince;
      if (hookHeld || heardThisPress || at < retryAfter) return false;
      if (at - downSince < WIN_HOOK_SILENT_MS) return false;
      retryAfter = at + retryDelay;
      retryDelay = Math.min(retryDelay * 2, WIN_HOOK_RETRY_MAX_MS);
      onDead();
      return true;
    },
  };
}

/** Per hook call, in call order. Only calls with nCode >= 0 are counted. */
export interface WinHookTimings {
  /** From entering our callback to returning CallNextHookEx's result. */
  callbackMs: number[];
  /**
   * When each call started, as performance.timeOrigin + performance.now(),
   * so it compares with the same sum taken on another thread.
   */
  startedAtMs: number[];
  /**
   * GetTickCount() at entry minus the event's own timestamp: how long the
   * key waited before our callback ran (1 ms resolution at best).
   */
  deliveryMs: number[];
  /** Calls past the buffer that weren't recorded. */
  dropped: number;
}

interface TapWorkerMessage {
  type: "ready" | "other" | "error" | "command" | "injected" | "timings";
  down?: boolean;
  missedUp?: boolean;
  vkCode?: number;
  /** With "ready": whether the mouse hook installed. */
  mouse?: boolean;
  code?: "permission" | "unavailable";
  timings?: WinHookTimings;
}

/**
 * Listens for one modifier from any focused app on Windows, with the same
 * call shape as startMacCommandTap. A worker installs a WH_KEYBOARD_LL hook
 * and pumps messages on its own thread, because the hook only fires on a
 * thread that pumps. The hook is listen-only and always calls CallNextHookEx.
 */
export function startWinKeyTap(
  handlers: CommandTapHandlers,
  modifier: DictationModifier = "command",
  testing?: WinKeyTapTesting
): () => void {
  const koffiPath =
    testing?.koffiPath ??
    (process.platform === "win32" ? resolveKoffiModulePath() : null);
  if (!koffiPath) {
    queueMicrotask(() => handlers.onFailed?.(new DictationTapUnavailable()));
    return () => {};
  }

  const stateConfig: WinKeyStateConfig = {
    targetVks: WIN_MODIFIER_VKS[modifier],
    modifierVks: WIN_ALL_MODIFIER_VKS,
    includeInjected: testing?.includeInjected === true,
    reportInjected: typeof testing?.onInjectedKey === "function",
    missedReleaseGapMs: WIN_MISSED_RELEASE_GAP_MS,
  };

  const watchdogDeps =
    testing?.watchdog ??
    (testing?.koffiPath === undefined ? realWatchdogDeps() : null);

  let stopped = false;
  let restarts = 0;
  let readyDelivered = false;
  let watchdog: WinHookWatchdog | null = null;
  // The hook's own reports go through here, so the watchdog sees them too.
  const tapHandlers: CommandTapHandlers = {
    ...handlers,
    onReady: () => {
      // A restart is internal: the caller hears "ready" once, from whichever
      // hook gets there first.
      if (readyDelivered) return;
      readyDelivered = true;
      handlers.onReady?.();
    },
    onCommandFlag: (down) => {
      watchdog?.sawKey(down);
      handlers.onCommandFlag(down);
    },
  };

  let stopWorker = spawnTapWorker(koffiPath, stateConfig, tapHandlers, testing);
  if (!watchdogDeps) {
    return () => {
      if (stopped) return;
      stopped = true;
      stopWorker();
    };
  }

  watchdog = createWinHookWatchdog(stateConfig.targetVks, watchdogDeps, () => {
    if (stopped) return;
    restarts += 1;
    console.warn(
      `[Dictation] the shortcut key is down but the keyboard hook is silent; restarting it (restart ${restarts})`
    );
    stopWorker();
    watchdog?.reset();
    stopWorker = spawnTapWorker(koffiPath, stateConfig, tapHandlers, testing);
  });
  const setTimer = watchdogDeps.setInterval ?? setInterval;
  const clearTimer =
    watchdogDeps.clearInterval ??
    ((handle: unknown) =>
      clearInterval(handle as ReturnType<typeof setInterval>));
  const timer = setTimer(() => {
    if (!stopped) watchdog?.check();
  }, WIN_HOOK_WATCHDOG_INTERVAL_MS);
  (timer as { unref?: () => void } | null)?.unref?.();

  return () => {
    if (stopped) return;
    stopped = true;
    clearTimer(timer);
    stopWorker();
  };
}

/** GetAsyncKeyState through the shared user32 bindings; Windows only. */
function realWatchdogDeps(): WinHookWatchdogDeps | null {
  if (process.platform !== "win32") return null;
  const user32 = loadWinUser32();
  if (!user32) return null;
  return { isKeyDown: (vk) => user32.isKeyDown(vk) };
}

/** Starts one hook worker; the returned function unhooks and ends it. */
function spawnTapWorker(
  koffiPath: string,
  stateConfig: WinKeyStateConfig,
  handlers: CommandTapHandlers,
  testing: WinKeyTapTesting | undefined
): () => void {
  const control = new Int32Array(new SharedArrayBuffer(4));
  const worker = new Worker(WIN_KEY_TAP_WORKER_SOURCE, {
    eval: true,
    workerData: {
      koffiPath,
      controlSab: control.buffer,
      stateConfig,
      measure: typeof testing?.onHookTimings === "function",
    },
  });

  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    Atomics.store(control, 0, 1);
    const killTimer = setTimeout(() => {
      void worker.terminate();
    }, 500);
    worker.once("exit", () => clearTimeout(killTimer));
  };

  worker.on("message", (message: TapWorkerMessage) => {
    // Sent as the worker exits, so it arrives after stop().
    if (message.type === "timings" && message.timings) {
      testing?.onHookTimings?.(message.timings);
      return;
    }
    if (stopped) return;
    if (message.type === "ready") {
      if (message.mouse !== true) {
        console.warn(
          "[Dictation] The mouse hook didn't install; a Ctrl+click can count as a tap"
        );
      }
      testing?.onMouseHook?.(message.mouse === true);
      handlers.onReady?.();
      return;
    }
    if (message.type === "command" && typeof message.down === "boolean") {
      // A release the hook never saw (the secure desktop) arrives as a
      // chord, so it can't count as a tap; see forwardWinTapSignal.
      forwardWinTapSignal(
        message.missedUp === true
          ? { type: "command", down: message.down, missedUp: true }
          : { type: "command", down: message.down },
        handlers
      );
      return;
    }
    if (message.type === "other") {
      forwardWinTapSignal({ type: "other" }, handlers);
      return;
    }
    if (
      message.type === "injected" &&
      typeof message.vkCode === "number" &&
      typeof message.down === "boolean"
    ) {
      testing?.onInjectedKey?.({ vkCode: message.vkCode, down: message.down });
      return;
    }
    if (message.type === "error") {
      handlers.onFailed?.(
        message.code === "permission"
          ? new DictationTapPermissionDenied()
          : new DictationTapUnavailable()
      );
    }
  });

  worker.on("error", (error) => {
    console.warn("[Dictation] shortcut listener crashed", error);
    if (!stopped) handlers.onFailed?.(new DictationTapUnavailable());
  });

  worker.on("exit", (code) => {
    testing?.onExit?.(code);
    if (stopped || code === 0) return;
    handlers.onFailed?.(new DictationTapUnavailable());
  });

  return stop;
}

// The key-state logic is shared with the unit tests through its source text;
// createWinKeyState is self-contained so it runs unchanged in the worker.
const WIN_KEY_TAP_WORKER_SOURCE = `
const { parentPort, workerData } = require("node:worker_threads");
const createWinKeyState = (${createWinKeyState.toString()});
listen();

function listen() {

const WH_KEYBOARD_LL = 13;
const QS_ALLINPUT = 0x04ff;
const MWMO_INPUTAVAILABLE = 0x0004;
const PM_REMOVE = 0x0001;
// Upper bound on how long stop() waits; hook calls wake the pump at once.
const PUMP_WAIT_MS = 100;

const control = new Int32Array(workerData.controlSab);

function post(message) {
  parentPort.postMessage(message);
}

let koffi;
try {
  koffi = require(workerData.koffiPath);
} catch {
  post({ type: "error", code: "unavailable" });
  return;
}

let KBDLLHOOKSTRUCT;
let MSG;
let LowLevelKeyboardProc;
let SetWindowsHookExW;
let CallNextHookEx;
let UnhookWindowsHookEx;
let MsgWaitForMultipleObjectsEx;
let PeekMessageW;
let GetModuleHandleW;
let GetAsyncKeyState;
try {
  const user32 = koffi.load("user32.dll");
  const kernel32 = koffi.load("kernel32.dll");
  KBDLLHOOKSTRUCT = koffi.struct("KBDLLHOOKSTRUCT", {
    vkCode: "uint32",
    scanCode: "uint32",
    flags: "uint32",
    time: "uint32",
    dwExtraInfo: "uintptr",
  });
  const POINT = koffi.struct("POINT", { x: "int32", y: "int32" });
  MSG = koffi.struct("MSG", {
    hwnd: "void *",
    message: "uint32",
    wParam: "uintptr",
    lParam: "intptr",
    time: "uint32",
    pt: POINT,
    lPrivate: "uint32",
  });
  LowLevelKeyboardProc = koffi.proto(
    "intptr __stdcall LowLevelKeyboardProc(int nCode, uintptr wParam, void *lParam)"
  );
  SetWindowsHookExW = user32.func(
    "void * __stdcall SetWindowsHookExW(int idHook, LowLevelKeyboardProc *lpfn, void *hmod, uint32 dwThreadId)"
  );
  CallNextHookEx = user32.func(
    "intptr __stdcall CallNextHookEx(void *hhk, int nCode, uintptr wParam, void *lParam)"
  );
  UnhookWindowsHookEx = user32.func("int __stdcall UnhookWindowsHookEx(void *hhk)");
  GetAsyncKeyState = user32.func("int16 __stdcall GetAsyncKeyState(int vKey)");
  MsgWaitForMultipleObjectsEx = user32.func(
    "uint32 __stdcall MsgWaitForMultipleObjectsEx(uint32 nCount, void *pHandles, uint32 dwMilliseconds, uint32 dwWakeMask, uint32 dwFlags)"
  );
  PeekMessageW = user32.func(
    "int __stdcall PeekMessageW(_Out_ MSG *lpMsg, void *hWnd, uint32 wMsgFilterMin, uint32 wMsgFilterMax, uint32 wRemoveMsg)"
  );
  GetModuleHandleW = kernel32.func(
    "void * __stdcall GetModuleHandleW(const char16_t *lpModuleName)"
  );
} catch {
  post({ type: "error", code: "unavailable" });
  return;
}

// Called only when a held key has been silent past the missed-release gap and
// would change the answer (see createWinKeyState), never on every event.
const state = createWinKeyState(
  workerData.stateConfig,
  (vk) => (Number(GetAsyncKeyState(vk)) & 0x8000) !== 0
);
let hook = null;

// Smoke test only: time each call into fixed buffers, so measuring adds no
// allocation to the callback it measures.
const MAX_TIMINGS = 50000;
const measure = workerData.measure === true;
let GetTickCount = null;
let timings = null;
if (measure) {
  try {
    GetTickCount = koffi.load("kernel32.dll").func("uint32 __stdcall GetTickCount()");
  } catch {
    GetTickCount = null;
  }
  timings = {
    callback: new Float64Array(MAX_TIMINGS),
    started: new Float64Array(MAX_TIMINGS),
    delivery: new Float64Array(MAX_TIMINGS),
    count: 0,
    dropped: 0,
  };
}

// Windows drops a hook that is slow to return, so do as little as possible:
// read the struct, update the state, post at most one message, pass it on.
const callback = koffi.register((nCode, wParam, lParam) => {
  const startedAt = measure ? performance.now() : 0;
  const tickAtStart = measure && GetTickCount ? GetTickCount() : 0;
  let eventTime = -1;
  if (nCode >= 0) {
    try {
      const info = koffi.decode(lParam, KBDLLHOOKSTRUCT);
      if (measure) eventTime = info.time;
      const signal = state.push({
        message: Number(wParam),
        vkCode: info.vkCode,
        scanCode: info.scanCode,
        flags: info.flags,
        time: info.time,
      });
      if (signal) post(signal);
    } catch {
      // Keep the hook alive. One bad event should not stop global listening.
    }
  }
  const result = CallNextHookEx(hook, nCode, wParam, lParam);
  if (measure && nCode >= 0) {
    if (timings.count < MAX_TIMINGS) {
      const index = timings.count++;
      timings.started[index] = performance.timeOrigin + startedAt;
      timings.callback[index] = performance.now() - startedAt;
      timings.delivery[index] =
        eventTime >= 0 && GetTickCount ? (tickAtStart - eventTime) >>> 0 : -1;
    } else {
      timings.dropped += 1;
    }
  }
  return result;
}, koffi.pointer(LowLevelKeyboardProc));

try {
  hook = SetWindowsHookExW(WH_KEYBOARD_LL, callback, GetModuleHandleW(null), 0);
} catch {
  hook = null;
}

if (hook == null || hook === 0 || hook === 0n) {
  koffi.unregister(callback);
  post({ type: "error", code: "unavailable" });
  return;
}

// A mouse button or wheel while the shortcut is held is another key, so two
// quick Ctrl+clicks are not a double-tap. Moves return at once. If this hook
// can't be installed, the keyboard hook still runs.
const WH_MOUSE_LL = 14;
const WM_MOUSEMOVE = 0x0200;
let mouseHook = null;
let mouseCallback = null;
try {
  mouseCallback = koffi.register((nCode, wParam, lParam) => {
    if (nCode >= 0 && Number(wParam) !== WM_MOUSEMOVE) {
      try {
        const signal = state.mouse(Number(wParam));
        if (signal) post(signal);
      } catch {
        // Keep the hook alive.
      }
    }
    return CallNextHookEx(mouseHook, nCode, wParam, lParam);
  }, koffi.pointer(LowLevelKeyboardProc));
} catch {
  mouseCallback = null;
}
if (mouseCallback !== null) {
  try {
    mouseHook = SetWindowsHookExW(WH_MOUSE_LL, mouseCallback, GetModuleHandleW(null), 0);
  } catch {
    mouseHook = null;
  }
  if (mouseHook == null || mouseHook === 0 || mouseHook === 0n) {
    try { koffi.unregister(mouseCallback); } catch { /* already gone */ }
    mouseCallback = null;
    mouseHook = null;
  }
}

post({ type: "ready", mouse: mouseHook !== null });

const msg = {};
while (Atomics.load(control, 0) === 0) {
  try {
    // Hook calls arrive as sent messages: the wait wakes for them and
    // PeekMessage runs the callback on this thread.
    MsgWaitForMultipleObjectsEx(0, null, PUMP_WAIT_MS, QS_ALLINPUT, MWMO_INPUTAVAILABLE);
    while (Atomics.load(control, 0) === 0 && PeekMessageW(msg, null, 0, 0, PM_REMOVE)) {
      // This thread owns no windows, so there is nothing to dispatch.
    }
  } catch {
    // A single pump error should not drop the shortcut.
  }
}

try {
  UnhookWindowsHookEx(hook);
} catch {
  // The process is already shutting the listener down.
}
koffi.unregister(callback);
if (mouseHook !== null) {
  try { UnhookWindowsHookEx(mouseHook); } catch { /* already gone */ }
  try { koffi.unregister(mouseCallback); } catch { /* already gone */ }
}

if (measure) {
  const count = timings.count;
  post({
    type: "timings",
    timings: {
      callbackMs: Array.from(timings.callback.subarray(0, count)),
      startedAtMs: Array.from(timings.started.subarray(0, count)),
      deliveryMs: Array.from(timings.delivery.subarray(0, count)),
      dropped: timings.dropped,
    },
  });
}
}
`;
