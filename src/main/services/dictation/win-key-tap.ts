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
  WIN_ALL_MODIFIER_VKS,
  WIN_MISSED_RELEASE_GAP_MS,
  WIN_MODIFIER_VKS,
  type WinKeyStateConfig,
} from "./win-input";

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
  /** Called once the hooks are in: whether the mouse hook installed too. */
  onMouseHook?: (installed: boolean) => void;
  /** Load this Koffi module instead of the real one (unit tests). */
  koffiPath?: string;
  /**
   * Time every hook call and report them once the hook is gone (smoke test).
   * Windows silently removes a low-level hook that is too slow to return.
   */
  onHookTimings?: (timings: WinHookTimings) => void;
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
  /** With "ready": whether the mouse hook installed. */
  mouse?: boolean;
  down?: boolean;
  missedUp?: boolean;
  vkCode?: number;
  code?: "permission" | "unavailable";
  timings?: WinHookTimings;
}

/**
 * Listens for one modifier from any focused app on Windows, with the same
 * call shape as startMacCommandTap. A worker installs a WH_KEYBOARD_LL hook
 * and pumps messages on its own thread, because the hook only fires on a
 * thread that pumps. The hook is listen-only and always calls CallNextHookEx.
 *
 * The same thread also installs a WH_MOUSE_LL hook, so a mouse button or
 * wheel used while the modifier is held makes that press a chord: two quick
 * Ctrl+clicks are not a double-tap. A mouse hook rather than reading button
 * state at the key-up, because a click is over by the time Ctrl goes up; and
 * on the same thread as the keyboard hook, because Windows calls both hooks
 * one input at a time, in the order the input happened, so the click is
 * always seen between that Ctrl's down and up. Moves (most calls) return at
 * once. If only the mouse hook fails, the keyboard hook still runs.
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
const WH_MOUSE_LL = 14;
const WM_MOUSEMOVE = 0x0200;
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

// Every mouse event in the session comes through here, so moves go straight
// on: no decode, no state, no message. Both hook procs share one signature.
let mouseHook = null;
const mouseCallback = koffi.register((nCode, wParam, lParam) => {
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
try {
  mouseHook = SetWindowsHookExW(WH_MOUSE_LL, mouseCallback, GetModuleHandleW(null), 0);
} catch {
  mouseHook = null;
}
if (mouseHook == null || mouseHook === 0 || mouseHook === 0n) {
  mouseHook = null;
  koffi.unregister(mouseCallback);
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
  try {
    UnhookWindowsHookEx(mouseHook);
  } catch {
    // As above.
  }
  koffi.unregister(mouseCallback);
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
