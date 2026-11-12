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
  shouldReinstallWinHooks,
  VK,
  WIN_ALL_MODIFIER_VKS,
  WIN_HOOK_WATCHDOG,
  WIN_MISSED_RELEASE_GAP_MS,
  WIN_MODIFIER_VKS,
  type WinHookWatchdogConfig,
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
   * Called after each reinstall of the hooks: whether a new mouse hook went
   * in, and whether this repeats the last reinstall with no keyboard-hook
   * call since.
   */
  onRehook?: (mouse: boolean, repeat: boolean) => void;
  /** Called for each reinstall that failed, the old hooks kept: how many in a row. */
  onRehookFailed?: (failures: number) => void;
  /**
   * Hands over a function that makes the worker reinstall both hooks on its
   * next pump turn, as its own watchdog does (smoke and unit tests).
   */
  exposeRehook?: (rehook: () => void) => void;
  /** In-worker reinstall timings instead of WIN_HOOK_WATCHDOG. */
  watchdog?: WinHookWatchdogConfig;
  /**
   * Run the hold watchdog with these stand-ins (unit tests). Without it that
   * watchdog runs only on Windows with the real tap, never with a fake Koffi.
   */
  holdWatchdog?: WinHookWatchdogDeps;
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
 * The worker reinstalls both hooks when the system sees input they missed.
 * This check is the other path: the shortcut key held down for
 * WIN_HOOK_SILENT_MS, by its own samples, while the hook has said nothing
 * since the press began. A quick tap never reaches that, so it asks for a
 * worker restart only for a long hold.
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
  type:
    | "ready"
    | "rehooked"
    | "rehook-failed"
    | "other"
    | "error"
    | "command"
    | "injected"
    | "timings";
  down?: boolean;
  missedUp?: boolean;
  vkCode?: number;
  /**
   * With "ready": whether the mouse hook is installed. With "rehooked":
   * whether a new one went in (the old one may have been removed too).
   */
  mouse?: boolean;
  /** With "rehooked": no keyboard-hook call since the last reinstall. */
  repeat?: boolean;
  /** With "rehook-failed": failed reinstalls in a row, no keyboard-hook call between. */
  failures?: number;
  code?: "permission" | "unavailable";
  /**
   * With "error": the hooks look gone, and reinstalling them failed
   * watchdog.reinstallAttempts times in a row.
   */
  rehook?: boolean;
  timings?: WinHookTimings;
}

/**
 * Listens for one modifier from any focused app on Windows, with the same
 * call shape as startMacCommandTap. A worker installs a WH_KEYBOARD_LL hook
 * and pumps messages on its own thread, because the hook only fires on a
 * thread that pumps. The hook is listen-only and always calls CallNextHookEx.
 *
 * The same thread installs a mouse hook, so a click or wheel while the
 * shortcut is held is a chord. Windows can remove both hooks at once. The
 * worker puts both back when GetLastInputInfo shows input neither hook saw,
 * and a held shortcut key the hook never reports restarts the worker.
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

  const holdDeps =
    testing?.holdWatchdog ??
    (testing?.koffiPath === undefined ? realWatchdogDeps() : null);
  const hookWatch = testing?.watchdog ?? WIN_HOOK_WATCHDOG;

  let stopped = false;
  let restarts = 0;
  let readyDelivered = false;
  let watchdog: WinHookWatchdog | null = null;
  // The latest worker's stop/reinstall flags. A restart replaces the buffer;
  // the switch handed to the smoke test keeps writing the current one.
  let currentControl: Int32Array | null = null;
  testing?.exposeRehook?.(() => {
    if (currentControl) Atomics.store(currentControl, 1, 1);
  });
  // The hook's own reports go through here, so the hold watchdog sees them too.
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

  const spawn = (): (() => void) => {
    const control = new Int32Array(new SharedArrayBuffer(8));
    currentControl = control;
    return spawnTapWorker(
      koffiPath,
      stateConfig,
      tapHandlers,
      testing,
      control,
      hookWatch
    );
  };
  let stopWorker = spawn();
  if (!holdDeps) {
    return () => {
      if (stopped) return;
      stopped = true;
      stopWorker();
    };
  }

  watchdog = createWinHookWatchdog(stateConfig.targetVks, holdDeps, () => {
    if (stopped) return;
    restarts += 1;
    console.warn(
      `[Dictation] the shortcut key is down but the keyboard hook is silent; restarting it (restart ${restarts})`
    );
    stopWorker();
    watchdog?.reset();
    stopWorker = spawn();
  });
  const setTimer = holdDeps.setInterval ?? setInterval;
  const clearTimer =
    holdDeps.clearInterval ??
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
  testing: WinKeyTapTesting | undefined,
  control: Int32Array,
  hookWatch: WinHookWatchdogConfig
): () => void {
  // [0]: stop. [1]: reinstall both hooks on the next pump turn.
  const worker = new Worker(WIN_KEY_TAP_WORKER_SOURCE, {
    eval: true,
    workerData: {
      koffiPath,
      controlSab: control.buffer,
      stateConfig,
      measure: typeof testing?.onHookTimings === "function",
      watchdog: hookWatch,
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
    if (message.type === "rehooked") {
      // Not a failure: an administrator window in front looks the same, and
      // keeps doing so every minReinstallMs. One line per stretch.
      if (message.repeat !== true) {
        console.log(
          `[Dictation] Reinstalled the keyboard hook (input went by unseen)${message.mouse === true ? "" : "; no new mouse hook"}`
        );
      }
      testing?.onRehook?.(message.mouse === true, message.repeat === true);
      return;
    }
    if (message.type === "rehook-failed") {
      const failures = message.failures ?? 1;
      if (failures === 1) {
        console.warn(
          "[Dictation] Couldn't reinstall the keyboard hook; keeping the old one and trying again"
        );
      }
      testing?.onRehookFailed?.(failures);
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
      if (message.rehook === true) {
        console.warn(
          "[Dictation] The keyboard hook is gone and couldn't be reinstalled"
        );
      }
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
const shouldReinstallWinHooks = (${shouldReinstallWinHooks.toString()});
listen();

function listen() {

const WH_KEYBOARD_LL = 13;
const WH_MOUSE_LL = 14;
const WM_MOUSEMOVE = 0x0200;
const QS_ALLINPUT = 0x04ff;
const MWMO_INPUTAVAILABLE = 0x0004;
const PM_REMOVE = 0x0001;
// Upper bound on how long stop() waits. Hook calls wake the pump at once, so
// a tap's down edge is sampled while the key is still down. A press still
// down this long after that, with no call, is missed too.
const PUMP_WAIT_MS = 40;
const PROBE_HOLD_MS = 40;
const MOUSE_BUTTONS = [0x01, 0x02, 0x04, 0x05, 0x06];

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
let user32;
let kernel32;
try {
  user32 = koffi.load("user32.dll");
  kernel32 = koffi.load("kernel32.dll");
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

// The watchdog's two calls, once every few seconds. Without them the hooks
// still run; only the check for a silently removed hook is off.
let GetLastInputInfo = null;
let WatchTickCount = null;
let lastInput = null;
try {
  const LASTINPUTINFO = koffi.struct("LASTINPUTINFO", {
    cbSize: "uint32",
    dwTime: "uint32",
  });
  GetLastInputInfo = user32.func(
    "int __stdcall GetLastInputInfo(_Inout_ LASTINPUTINFO *plii)"
  );
  WatchTickCount = kernel32.func("uint32 __stdcall GetTickCount()");
  lastInput = { cbSize: 8, dwTime: 0 };
} catch {
  GetLastInputInfo = null;
  WatchTickCount = null;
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
// Each hook has its own clock. A mouse move must not make a dead keyboard
// hook look alive, and a key must not make a dead mouse hook look alive.
// Plain JS, no native call, so it costs the hooks nothing.
let lastKeyboardCallAt = performance.now();
let lastMouseCallAt = -Infinity;

const callback = koffi.register((nCode, wParam, lParam) => {
  lastKeyboardCallAt = performance.now();
  const startedAt = measure ? lastKeyboardCallAt : 0;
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

// A hook handle, or null if Windows wouldn't install it.
function installHook(id, proc) {
  let handle = null;
  try {
    handle = SetWindowsHookExW(id, proc, GetModuleHandleW(null), 0);
  } catch {
    handle = null;
  }
  return handle == null || handle === 0 || handle === 0n ? null : handle;
}

function unhook(handle) {
  try {
    UnhookWindowsHookEx(handle);
  } catch {
    // Windows may already have removed it.
  }
}

hook = installHook(WH_KEYBOARD_LL, callback);
if (hook === null) {
  koffi.unregister(callback);
  post({ type: "error", code: "unavailable" });
  return;
}

// Every mouse event in the session comes through here, so moves go straight
// on: no decode, no state, no message. Both hook procs share one signature.
// A failed install keeps the callback so a later try can use it. The keyboard
// hook still runs either way.
let mouseHook = null;
let mouseCallback = null;
// The last mouse install failed, or never succeeded. The old handle may still
// be set; Windows may already have removed it, so it is not proof the hook
// is in.
let mouseNeedsRetry = false;
let nextMouseTryAt = 0;

function registerMouseCallback() {
  if (mouseCallback !== null) return true;
  try {
    mouseCallback = koffi.register((nCode, wParam, lParam) => {
      lastMouseCallAt = performance.now();
      if (nCode >= 0) {
        const message = Number(wParam);
        if (message !== WM_MOUSEMOVE) {
          try {
            const signal = state.mouse(message);
            if (signal) post(signal);
          } catch {
            // Keep the hook alive.
          }
        }
      }
      return CallNextHookEx(mouseHook, nCode, wParam, lParam);
    }, koffi.pointer(LowLevelKeyboardProc));
  } catch {
    mouseCallback = null;
  }
  return mouseCallback !== null;
}

// Installs a new mouse hook. False keeps whatever was there (possibly nothing).
function tryInstallMouse() {
  if (!registerMouseCallback()) {
    mouseNeedsRetry = true;
    return false;
  }
  const nextMouse = installHook(WH_MOUSE_LL, mouseCallback);
  if (nextMouse === null) {
    mouseNeedsRetry = true;
    return false;
  }
  if (mouseHook !== null) unhook(mouseHook);
  mouseHook = nextMouse;
  lastMouseCallAt = performance.now();
  mouseNeedsRetry = false;
  return true;
}

const watchdog = workerData.watchdog;
tryInstallMouse();
if (mouseNeedsRetry) nextMouseTryAt = performance.now() + watchdog.minReinstallMs;

post({ type: "ready", mouse: mouseHook !== null });

// Reinstalls both hooks, the new keyboard hook in before the old one goes,
// so no key falls between them (hook calls only run while this thread pumps).
// False when the keyboard hook can't be installed again: the old hooks stay.
// A mouse install that fails does not fail this: the keyboard hook is in,
// and tryInstallMouse has asked for another try.
function reinstallHooks(repeat) {
  const nextHook = installHook(WH_KEYBOARD_LL, callback);
  if (nextHook === null) return false;
  unhook(hook);
  hook = nextHook;
  lastKeyboardCallAt = performance.now();
  const mouseOk = tryInstallMouse();
  if (!mouseOk) nextMouseTryAt = performance.now() + watchdog.minReinstallMs;
  post({ type: "rehooked", mouse: mouseOk, repeat });
  return true;
}

// The stale check (shouldReinstallWinHooks) runs between pump turns and
// reads the last input only every watchdog.checkMs. The press probe runs
// every turn, so a tap the other hook is masking does not wait for that.
let nextCheckAt = performance.now() + watchdog.checkMs;
let lastReinstallAt = -Infinity;
// When the last reinstall ended, and whether it worked. A keyboard-hook call
// after it means the keyboard hook (old or new) works; a mouse-hook call
// doesn't count.
let lastReinstallEndedAt = -Infinity;
let lastReinstallWorked = false;
// Failed reinstalls in a row with no keyboard-hook call since: the old hooks
// are kept, and only after watchdog.reinstallAttempts of these are they gone.
// Mouse events don't reset it, or a dead keyboard hook beside a live mouse
// hook would never be reported.
let failedReinstalls = 0;

function sinceLastInputMs() {
  if (GetLastInputInfo === null || WatchTickCount === null) return NaN;
  try {
    lastInput.cbSize = 8;
    if (!GetLastInputInfo(lastInput)) return NaN;
    // The tick is read second, so it is never older than the input. Both
    // wrap every ~49.7 days; the unsigned difference survives that.
    return (Number(WatchTickCount()) - Number(lastInput.dwTime)) >>> 0;
  } catch {
    return NaN;
  }
}

function keyDown(vk) {
  try {
    return (Number(GetAsyncKeyState(vk)) & 0x8000) !== 0;
  } catch {
    return false;
  }
}

// True when a press was down and its hook never reported it. A call during
// this pump, or any call since the press was first seen, means the hook is
// alive. A short tap is caught when it goes back up; a hold is caught once
// it has outlasted one sample. The first sample only records the press: it
// can run in the moment before a healthy hook's queued call.
function pressMissed(down, since, heardAt, now, pumpStarted) {
  if (heardAt >= pumpStarted || (since !== null && heardAt >= since)) {
    if (!down) return { since: null, missed: false };
    return { since: since === null ? heardAt : since, missed: false };
  }
  if (!down) return { since: null, missed: since !== null };
  if (since === null) return { since: now, missed: false };
  return { since, missed: now - since >= PROBE_HOLD_MS };
}

const targetVks = workerData.stateConfig.targetVks;
let shortcutSince = null;
let buttonSince = null;
const msg = {};
while (Atomics.load(control, 0) === 0) {
  const pumpStarted = performance.now();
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
  if (Atomics.load(control, 0) !== 0) break;

  const now = performance.now();
  // A mouse install that failed is tried again even while the keyboard hook
  // is being called. The kept handle is not treated as success.
  if (mouseNeedsRetry && now >= nextMouseTryAt) {
    nextMouseTryAt = now + watchdog.minReinstallMs;
    const mouseOk = tryInstallMouse();
    post({ type: "rehooked", mouse: mouseOk, repeat: true });
    if (mouseOk) {
      shortcutSince = null;
      buttonSince = null;
    }
  }

  const shortcut = pressMissed(
    targetVks.some((vk) => keyDown(vk)),
    shortcutSince,
    lastKeyboardCallAt,
    now,
    pumpStarted
  );
  shortcutSince = shortcut.since;
  let buttonDown = false;
  for (let i = 0; i < MOUSE_BUTTONS.length; i += 1) {
    if (keyDown(MOUSE_BUTTONS[i])) {
      buttonDown = true;
      break;
    }
  }
  const button = pressMissed(
    buttonDown,
    buttonSince,
    lastMouseCallAt,
    now,
    pumpStarted
  );
  buttonSince = button.since;

  const forced = Atomics.exchange(control, 1, 0) !== 0;
  const cooled = now - lastReinstallAt >= watchdog.minReinstallMs;
  let stale = false;
  if (forced || now >= nextCheckAt) {
    nextCheckAt = now + watchdog.checkMs;
    // The newer clock only. A live hook must not vouch for the other one;
    // the press probe above does that. Both quiet against fresh system input
    // still means both hooks are gone.
    const lastEither = Math.max(lastKeyboardCallAt, lastMouseCallAt);
    stale =
      forced ||
      shouldReinstallWinHooks(
        {
          sinceCallbackMs: now - lastEither,
          sinceInputMs: sinceLastInputMs(),
          sinceReinstallMs: now - lastReinstallAt,
        },
        watchdog
      );
  }
  const missed = cooled && (shortcut.missed || button.missed);
  if (!stale && !missed) continue;

  const calledSince = lastKeyboardCallAt > lastReinstallEndedAt;
  if (calledSince) failedReinstalls = 0;
  lastReinstallAt = now;
  const worked = reinstallHooks(!calledSince && lastReinstallWorked);
  lastReinstallEndedAt = performance.now();
  lastReinstallWorked = worked;
  shortcutSince = null;
  buttonSince = null;
  if (worked) {
    failedReinstalls = 0;
    continue;
  }
  failedReinstalls += 1;
  if (failedReinstalls >= watchdog.reinstallAttempts) {
    post({ type: "error", code: "unavailable", rehook: true });
    break;
  }
  post({ type: "rehook-failed", failures: failedReinstalls });
}

unhook(hook);
koffi.unregister(callback);
if (mouseHook !== null) unhook(mouseHook);
if (mouseCallback !== null) koffi.unregister(mouseCallback);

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
