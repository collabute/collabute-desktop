import { Worker } from "node:worker_threads";
import type { DictationModifier } from "../../../shared/dictation-shortcut";
import { loadKoffi, resolveKoffiModulePath } from "./load-koffi";

const MODIFIER_MASKS: Record<DictationModifier, number> = {
  command: 0x00100000,
  control: 0x00040000,
  option: 0x00080000,
  shift: 0x00020000,
};

export class DictationTapPermissionDenied extends Error {
  constructor() {
    super(
      "Accessibility permission is required to hear the dictation shortcut."
    );
    this.name = "DictationTapPermissionDenied";
  }
}

export class DictationTapUnavailable extends Error {
  constructor() {
    super("System dictation shortcut is unavailable.");
    this.name = "DictationTapUnavailable";
  }
}

export interface CommandTapHandlers {
  onReady?: () => void;
  /** `resync`: read from the keyboard's state after a key change was missed. */
  onCommandFlag: (down: boolean, resync?: boolean) => void;
  onOtherKeyDown: () => void;
  onFailed?: (
    error: DictationTapPermissionDenied | DictationTapUnavailable
  ) => void;
}

interface TapWorkerMessage {
  type: "ready" | "other" | "error" | "command";
  down?: boolean;
  resync?: boolean;
  code?: "permission" | "unavailable";
}

/**
 * Listens for one modifier from any focused app.
 * The tap has its own run loop. Electron's main run loop only delivers a
 * session tap while Collabute itself is focused.
 */
export function startMacCommandTap(
  handlers: CommandTapHandlers,
  modifier: DictationModifier = "command"
): () => void {
  const koffiPath = resolveKoffiModulePath();
  if (!koffiPath) {
    queueMicrotask(() => handlers.onFailed?.(new DictationTapUnavailable()));
    return () => {};
  }

  const control = new Int32Array(new SharedArrayBuffer(4));
  const worker = new Worker(COMMAND_TAP_WORKER_SOURCE, {
    eval: true,
    workerData: {
      koffiPath,
      controlSab: control.buffer,
      modifierMask: MODIFIER_MASKS[modifier],
      otherMask: Object.values(MODIFIER_MASKS).reduce(
        (mask, value) =>
          value === MODIFIER_MASKS[modifier] ? mask : mask | value,
        0
      ),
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
    if (stopped) return;
    if (message.type === "ready") {
      handlers.onReady?.();
      return;
    }
    if (message.type === "command" && typeof message.down === "boolean") {
      handlers.onCommandFlag(message.down, message.resync === true);
      return;
    }
    if (message.type === "other") {
      handlers.onOtherKeyDown();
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
    if (stopped || code === 0) return;
    handlers.onFailed?.(new DictationTapUnavailable());
  });

  return stop;
}

let readFlags: (() => bigint) | null | undefined;

/** Whether the modifier is down on the keyboard now; null when unknown. */
export function isMacModifierDown(modifier: DictationModifier): boolean | null {
  if (readFlags === undefined) {
    readFlags = null;
    const koffi = loadKoffi();
    try {
      const flagsState = koffi
        ?.load("/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics")
        .func("uint64 CGEventSourceFlagsState(int32 stateID)");
      // kCGEventSourceStateHIDSystemState: the physical keys.
      if (flagsState) readFlags = () => BigInt(flagsState(1));
    } catch (error) {
      console.warn("[Dictation] Could not read the modifier state", error);
    }
  }
  if (!readFlags) return null;
  try {
    return (readFlags() & BigInt(MODIFIER_MASKS[modifier])) !== 0n;
  } catch {
    return null;
  }
}

const COMMAND_TAP_WORKER_SOURCE = `
const { parentPort, workerData } = require("node:worker_threads");
listen();

function listen() {

const kCGSessionEventTap = 1;
const kCGHeadInsertEventTap = 0;
const kCGEventTapOptionListenOnly = 1;
const kCGEventKeyDown = 10;
const kCGEventFlagsChanged = 12;
// Mouse downs: ⌃-click and the like are chords too, not a hold.
const MOUSE_EVENTS = [1, 3, 25];
const kCGKeyboardEventAutorepeat = 8;
const kCGKeyboardEventKeycode = 9;
// Caps lock (57) and fn (63) are left out: with the shortcut held they are chords.
const MODIFIER_KEYCODES = new Set([54, 55, 56, 58, 59, 60, 61, 62]);
const modifierMask = BigInt(workerData.modifierMask);
const otherMask = BigInt(workerData.otherMask);

const control = new Int32Array(workerData.controlSab);

function post(message) {
  parentPort.postMessage(message);
}

function flagValue(flags) {
  return typeof flags === "bigint" ? flags : BigInt(Number(flags));
}

function hasShortcut(flags) {
  return (flagValue(flags) & modifierMask) !== 0n;
}

let koffi;
try {
  koffi = require(workerData.koffiPath);
} catch {
  post({ type: "error", code: "unavailable" });
  return;
}

const graphics = koffi.load("/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics");
const foundation = koffi.load("/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation");
const tapCallbackType = koffi.proto(
  "void* TapCallback(void* proxy, uint32 type, void* event, void* userInfo)"
);
const createTap = graphics.func(
  "void* CGEventTapCreate(uint32 tap, uint32 place, uint32 options, uint64 eventsOfInterest, TapCallback *callback, void* userInfo)"
);
const eventFlags = graphics.func("uint64 CGEventGetFlags(void* event)");
const eventInteger = graphics.func(
  "int64 CGEventGetIntegerValueField(void* event, uint32 field)"
);
const enableTap = graphics.func("void CGEventTapEnable(void* tap, bool enable)");
const flagsState = graphics.func("uint64 CGEventSourceFlagsState(int32 stateID)");
const kCGEventSourceStateHIDSystemState = 1;
const runLoopSource = foundation.func(
  "void* CFMachPortCreateRunLoopSource(void* allocator, void* port, int64 order)"
);
const currentRunLoop = foundation.func("void* CFRunLoopGetCurrent()");
const runInMode = foundation.func(
  "int32 CFRunLoopRunInMode(void* mode, double seconds, bool returnAfterSourceHandled)"
);
const addSource = foundation.func(
  "void CFRunLoopAddSource(void* loop, void* source, void* mode)"
);
const removeSource = foundation.func(
  "void CFRunLoopRemoveSource(void* loop, void* source, void* mode)"
);
const release = foundation.func("void CFRelease(void* value)");
const commonModes = koffi.decode(foundation.symbol("kCFRunLoopCommonModes"), "void*");
const defaultMode = koffi.decode(foundation.symbol("kCFRunLoopDefaultMode"), "void*");

let port = null;
let commandDown = false;

// macOS turns the tap off (timeout, secure input, the lock screen) and drops
// what happened meanwhile, so a let-go can be missed. The keyboard's own state
// says where the modifier really is.
function resync() {
  try {
    const down = hasShortcut(flagsState(kCGEventSourceStateHIDSystemState));
    if (down === commandDown) return;
    commandDown = down;
    post({ type: "command", down, resync: true });
  } catch {
    // Keep listening; the next key change corrects it.
  }
}

const registered = koffi.register((proxy, type, event) => {
  const eventType = Number(type) >>> 0;
  if (eventType === 0xfffffffe || eventType === 0xffffffff) {
    if (port) enableTap(port, true);
    resync();
    return event;
  }

  try {
    if (eventType === kCGEventFlagsChanged) {
      const flags = eventFlags(event);
      const down = hasShortcut(flags);
      if (down !== commandDown) {
        commandDown = down;
        post({ type: "command", down });
      }
      // ⌃ with ⇧ (or any other modifier) is a chord, whichever came first.
      const keycode = Number(eventInteger(event, kCGKeyboardEventKeycode));
      if (
        down &&
        ((flagValue(flags) & otherMask) !== 0n || !MODIFIER_KEYCODES.has(keycode))
      ) {
        post({ type: "other" });
      }
    } else if (MOUSE_EVENTS.includes(eventType)) {
      if (commandDown) post({ type: "other" });
    } else if (eventType === kCGEventKeyDown && hasShortcut(eventFlags(event))) {
      // A listen-only tap never sees keys typed into a secure field (passwords).
      if (Number(eventInteger(event, kCGKeyboardEventAutorepeat)) !== 0) return event;
      const keycode = Number(eventInteger(event, kCGKeyboardEventKeycode));
      if (!MODIFIER_KEYCODES.has(keycode)) post({ type: "other" });
    }
  } catch {
    // Keep the tap alive. One bad event should not stop global listening.
  }

  return event;
}, koffi.pointer(tapCallbackType));

const eventMask = [kCGEventKeyDown, kCGEventFlagsChanged, ...MOUSE_EVENTS].reduce(
  (mask, type) => mask | (1n << BigInt(type)),
  0n
);
port = createTap(
  kCGSessionEventTap,
  kCGHeadInsertEventTap,
  kCGEventTapOptionListenOnly,
  eventMask,
  registered,
  null
);

if (port == null || port === 0 || port === 0n) {
  koffi.unregister(registered);
  post({ type: "error", code: "permission" });
  return;
}

const loop = currentRunLoop();
const source = runLoopSource(null, port, 0);
addSource(loop, source, commonModes);
enableTap(port, true);
post({ type: "ready" });

while (Atomics.load(control, 0) === 0) {
  try {
    // Timed out (3): no key event is queued, so the keyboard's state is current.
    if (runInMode(defaultMode, 0.2, true) === 3 && commandDown) resync();
  } catch {
    // A single run-loop error should not drop the shortcut.
  }
}

try {
  enableTap(port, false);
  removeSource(loop, source, commonModes);
  release(source);
  release(port);
} catch {
  // The process is already shutting the listener down.
}
koffi.unregister(registered);
}
`;
