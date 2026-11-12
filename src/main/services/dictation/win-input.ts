import type { DictationModifier } from "../../../shared/dictation-shortcut";

/**
 * Pure Windows input helpers: virtual-key tables, the low-level keyboard hook
 * state machine, the SendInput struct layout, and the modifier-release wait.
 * Nothing here touches user32, so it is tested on any OS; the native calls
 * live in win-user32.ts and the hook worker in win-key-tap.ts.
 */

export const VK = {
  SHIFT: 0x10,
  CONTROL: 0x11,
  MENU: 0x12,
  CAPITAL: 0x14,
  V: 0x56,
  LWIN: 0x5b,
  RWIN: 0x5c,
  F24: 0x87,
  LSHIFT: 0xa0,
  RSHIFT: 0xa1,
  LCONTROL: 0xa2,
  RCONTROL: 0xa3,
  LMENU: 0xa4,
  RMENU: 0xa5,
} as const;

export const WM_KEYDOWN = 0x0100;
export const WM_KEYUP = 0x0101;
export const WM_SYSKEYDOWN = 0x0104;
export const WM_SYSKEYUP = 0x0105;

/** KBDLLHOOKSTRUCT.flags bits. */
export const LLKHF_EXTENDED = 0x01;
export const LLKHF_LOWER_IL_INJECTED = 0x02;
export const LLKHF_INJECTED = 0x10;
export const LLKHF_ALTDOWN = 0x20;
export const LLKHF_UP = 0x80;

/** The fake left Ctrl that AltGr sends on European layouts uses this scan code. */
export const ALTGR_FAKE_CONTROL_SCAN = 0x21d;

/**
 * The keys that count as "the shortcut" for each modifier. The low-level hook
 * reports left/right variants; the generic code is kept for injected input
 * from tools that send VK_CONTROL and friends.
 */
export const WIN_MODIFIER_VKS: Record<DictationModifier, readonly number[]> = {
  control: [VK.CONTROL, VK.LCONTROL, VK.RCONTROL],
  shift: [VK.SHIFT, VK.LSHIFT, VK.RSHIFT],
  option: [VK.MENU, VK.LMENU, VK.RMENU],
  command: [VK.LWIN, VK.RWIN],
};

/**
 * Keys that never make a chord, like macOS's modifier keycodes: pressing Shift
 * while Ctrl is held is still a plain Ctrl press.
 */
export const WIN_ALL_MODIFIER_VKS: readonly number[] = [
  ...WIN_MODIFIER_VKS.control,
  ...WIN_MODIFIER_VKS.shift,
  ...WIN_MODIFIER_VKS.option,
  ...WIN_MODIFIER_VKS.command,
  VK.CAPITAL,
];

/** Physical modifier keys that must be up before we send Ctrl+V. */
export const PASTE_BLOCKING_VKS: readonly number[] = [
  VK.LSHIFT,
  VK.RSHIFT,
  VK.LCONTROL,
  VK.RCONTROL,
  VK.LMENU,
  VK.RMENU,
  VK.LWIN,
  VK.RWIN,
];

export interface WinKeyEvent {
  message: number;
  vkCode: number;
  scanCode: number;
  flags: number;
  /**
   * KBDLLHOOKSTRUCT.time: the event's own timestamp in ms, from the same
   * 32-bit tick counter as GetTickCount, so it wraps every ~49.7 days.
   */
  time: number;
}

/**
 * How long a held key must have been silent before a key-down for it may
 * count as a press after a release the hook never saw. Held keys auto-repeat,
 * and the slowest Windows repeat delay is 1 s, so a shorter gap is a repeat.
 * Coming back from the secure desktop always takes longer than this.
 */
export const WIN_MISSED_RELEASE_GAP_MS = 1500;

export interface WinKeyStateConfig {
  /** Keys of the chosen shortcut modifier. */
  targetVks: readonly number[];
  /** Every modifier key; these never count as "another key". */
  modifierVks: readonly number[];
  /** Test-only: treat injected input as real so a smoke test can drive the tap. */
  includeInjected: boolean;
  /** Test-only: report filtered injected events (modifier codes only). */
  reportInjected: boolean;
  /**
   * WIN_MISSED_RELEASE_GAP_MS in the app. A held key is only ever dropped as
   * "released where the hook couldn't see it" after this much silence.
   */
  missedReleaseGapMs: number;
}

export type WinTapSignal =
  | {
      type: "command";
      down: boolean;
      /**
       * The shortcut's release happened where the hook couldn't see it (the
       * secure desktop), and this signal reports it late. That release is
       * made up, so it must never count as a tap: see forwardWinTapSignal.
       * With `down: true` the event that found it is a fresh press.
       */
      missedUp?: true;
    }
  | { type: "other" }
  | { type: "injected"; vkCode: number; down: boolean };

export interface WinKeyState {
  push: (event: WinKeyEvent) => WinTapSignal | null;
  /**
   * A low-level mouse hook message (WM_*). A button press or wheel turn
   * while the shortcut is held makes that press a chord, like another key:
   * two quick Ctrl+clicks (or Ctrl+wheel zooms) are not a double-tap.
   */
  mouse: (message: number) => WinTapSignal | null;
}

/** WH_MOUSE_LL messages that count as "another key" while the shortcut is held. */
export const WIN_MOUSE_PRESS_MESSAGES: readonly number[] = [
  0x0201, // WM_LBUTTONDOWN
  0x0204, // WM_RBUTTONDOWN
  0x0207, // WM_MBUTTONDOWN
  0x020a, // WM_MOUSEWHEEL
  0x020b, // WM_XBUTTONDOWN
  0x020e, // WM_MOUSEHWHEEL
];

/**
 * Whether the OS says a key is down right now (GetAsyncKeyState in the hook).
 * Inside a low-level hook it reflects every key except the one in the current
 * event, which updates only after the hook returns.
 */
export type WinIsKeyDown = (vk: number) => boolean;

/**
 * Turns low-level keyboard hook events into the same samples the macOS tap
 * sends: the shortcut went down/up, or another key went down while it was held.
 *
 * The hook never sees key-ups on the secure desktop (Win+L, Ctrl+Alt+Del,
 * UAC), so a held key can be left behind. With `isKeyDown`, the state drops
 * such keys on the two paths where a stale key would change the answer: before
 * reporting another key, and when a shortcut key goes down while the shortcut
 * already looks held.
 *
 * "The OS says it's up" alone isn't proof of a missed release: a keyboard hook
 * that runs after ours (PowerToys, AutoHotkey, an RDP or VM client) can
 * swallow a key, so we see it go down and repeat while the OS key state never
 * does. So a held key is only checked once it has been silent for
 * `missedReleaseGapMs`, longer than any auto-repeat delay; until then a
 * key-down for it is a repeat. Most events cost no native call.
 *
 * This function runs inside the hook worker through its source text, so it
 * must stay self-contained: no imports, no module constants, no helpers.
 */
export function createWinKeyState(
  config: WinKeyStateConfig,
  isKeyDown?: WinIsKeyDown | null
): WinKeyState {
  const keyDown = 0x0100;
  const keyUp = 0x0101;
  const sysKeyDown = 0x0104;
  const sysKeyUp = 0x0105;
  const injectedMask = 0x10 | 0x02;
  const leftControl = 0xa2;
  const altGrFakeControlScan = 0x21d;
  // WIN_MOUSE_PRESS_MESSAGES, inlined: this runs from its source text.
  const mousePresses = new Set([0x201, 0x204, 0x207, 0x20a, 0x20b, 0x20e]);

  const target = new Set(config.targetVks);
  const modifiers = new Set(config.modifierVks);
  const gapMs = config.missedReleaseGapMs;
  // Held shortcut keys, each with the time of its last event we saw.
  const held = new Map<number, number>();

  // True only if `vk` has been silent for longer than any auto-repeat delay
  // and the OS says it's up. In a low-level hook the async key state hasn't
  // taken in the current event yet, so for the current key it still reports
  // the state from before this event: up means the previous press was
  // released unseen, down means this is an auto-repeat.
  const releasedUnseen = (vk: number, lastSeen: number, now: number) => {
    if (!isKeyDown) return false;
    // Signed 32-bit difference: survives the tick counter wrapping, and an
    // out-of-order timestamp reads as no gap.
    const gap = (now - lastSeen) | 0;
    if (gap <= gapMs) return false;
    try {
      return !isKeyDown(vk);
    } catch {
      return false;
    }
  };

  // Drops held keys whose release the hook never saw, except `current`.
  const dropReleased = (current: number, now: number) => {
    // Deleting the current entry while iterating a Map is safe.
    for (const [vk, lastSeen] of held) {
      if (vk === current) continue;
      if (releasedUnseen(vk, lastSeen, now)) held.delete(vk);
    }
  };

  return {
    push(event) {
      const down = event.message === keyDown || event.message === sysKeyDown;
      const up = event.message === keyUp || event.message === sysKeyUp;
      if (!down && !up) return null;

      const vk = event.vkCode;
      if ((event.flags & injectedMask) !== 0 && !config.includeInjected) {
        if (!config.reportInjected) return null;
        // Never echo what was typed: non-modifier keys report as 0.
        return { type: "injected", vkCode: modifiers.has(vk) ? vk : 0, down };
      }

      // AltGr = fake left Ctrl + right Alt. The fake Ctrl isn't a Ctrl press.
      if (vk === leftControl && event.scanCode === altGrFakeControlScan) {
        return null;
      }

      const now = event.time;

      if (target.has(vk)) {
        const wasHeld = held.size > 0;
        if (up) {
          held.delete(vk);
          return wasHeld && held.size === 0
            ? { type: "command", down: false }
            : null;
        }

        const lastSeen = held.get(vk);
        if (lastSeen !== undefined && !releasedUnseen(vk, lastSeen, now)) {
          // Auto-repeat (or a key held where the OS can't see it).
          held.set(vk, now);
          return null;
        }
        // Either a new key, or this one went up where the hook couldn't see.
        held.delete(vk);
        dropReleased(vk, now);
        const missedUp = wasHeld && held.size === 0;
        held.set(vk, now);
        // The second side of a left+right press changes nothing.
        if (wasHeld && !missedUp) return null;
        return missedUp
          ? { type: "command", down: true, missedUp: true }
          : { type: "command", down: true };
      }

      if (modifiers.has(vk)) return null;
      if (!down || held.size === 0) return null;
      dropReleased(vk, now);
      // Every held key was let go out of our sight: report that release now.
      if (held.size === 0) {
        return { type: "command", down: false, missedUp: true };
      }
      return { type: "other" };
    },

    mouse(message) {
      // No native calls here: the mouse hook sees every move system-wide.
      if (held.size === 0 || !mousePresses.has(message)) return null;
      return { type: "other" };
    },
  };
}

/**
 * Windows removes a low-level hook without telling anyone when its callback
 * takes too long. The keyboard and mouse hooks can go one at a time. The
 * hook worker checks every `checkMs` whether the system has seen input newer
 * than the last call into a hook that is still running (GetLastInputInfo);
 * if so it reinstalls both, at most once per `minReinstallMs`. A hook that
 * is still being called does not prove the other one is in: the worker also
 * reinstalls when the shortcut key or a mouse button is physically down and
 * that hook never reported the press.
 *
 * Windows also gives the hooks nothing while an administrator window (or the
 * secure desktop) has the input, so this fires there too. A reinstall is
 * harmless then, so it never marks the shortcut as failed; only a reinstall
 * that itself fails does.
 */
export interface WinHookWatchdogConfig {
  /** How often the worker compares, in ms. */
  checkMs: number;
  /** Input this much newer than the hooks' last call means they missed it. */
  staleMs: number;
  /** At most one reinstall per this long. */
  minReinstallMs: number;
  /**
   * Failed reinstalls in a row, with no hook call between them, before the
   * shortcut is reported failed. Until then the old hooks stay in.
   */
  reinstallAttempts: number;
}

export const WIN_HOOK_WATCHDOG: WinHookWatchdogConfig = {
  checkMs: 3_000,
  staleMs: 2_000,
  minReinstallMs: 30_000,
  reinstallAttempts: 3,
};

export interface WinHookWatch {
  /**
   * Since the last hook call the worker is counting, or since that hook was
   * (re)installed. The worker passes the newer of the two clocks, so this
   * alone cannot see one dead hook beside a live one.
   */
  sinceCallbackMs: number;
  /**
   * Since the system's last input (GetTickCount minus GetLastInputInfo), or
   * NaN when that couldn't be read.
   */
  sinceInputMs: number;
  /** Since the last reinstall; Infinity before the first one. */
  sinceReinstallMs: number;
}

/**
 * Whether this clock looks removed: the system saw input clearly newer than
 * the last call the worker is counting, and no reinstall happened too
 * recently. The worker passes the newer of the two hook clocks, so a live
 * hook hides a dead one here; the physical-key check in the worker covers
 * that.
 *
 * This function runs inside the hook worker through its source text, so it
 * must stay self-contained: no imports, no module constants, no helpers.
 */
export function shouldReinstallWinHooks(
  watch: WinHookWatch,
  config: WinHookWatchdogConfig
): boolean {
  const { sinceCallbackMs, sinceInputMs, sinceReinstallMs } = watch;
  // An unreadable or out-of-order last-input time is no evidence.
  if (!Number.isFinite(sinceInputMs) || sinceInputMs < 0) return false;
  if (!Number.isFinite(sinceCallbackMs) || sinceCallbackMs < 0) return false;
  if (!(sinceReinstallMs >= config.minReinstallMs)) return false;
  return sinceCallbackMs - sinceInputMs > config.staleMs;
}

export interface WinTapHandlers {
  onCommandFlag: (down: boolean) => void;
  onOtherKeyDown: () => void;
}

/**
 * Hands one signal to the tap handlers. A release the hook never saw is
 * reported as another key first, so the double-tap detector reads the
 * made-up press as a chord: it never counts as a tap, and it clears any
 * pending first tap. A fresh press after it is reported as a normal press.
 */
export function forwardWinTapSignal(
  signal: WinTapSignal,
  handlers: WinTapHandlers
): void {
  if (signal.type === "other") {
    handlers.onOtherKeyDown();
    return;
  }
  if (signal.type !== "command") return;
  if (signal.missedUp === true) {
    handlers.onOtherKeyDown();
    handlers.onCommandFlag(false);
    if (signal.down) handlers.onCommandFlag(true);
    return;
  }
  handlers.onCommandFlag(signal.down);
}

export interface WinKeyStroke {
  vk: number;
  scan: number;
  up: boolean;
  extended?: boolean;
}

export const INPUT_KEYBOARD = 1;
export const KEYEVENTF_EXTENDEDKEY = 0x0001;
export const KEYEVENTF_KEYUP = 0x0002;

/**
 * Byte layout of `INPUT` with its `KEYBDINPUT` member. The union is sized by
 * MOUSEINPUT and aligned to ULONG_PTR, so 64-bit Windows (x64 and ARM64 are
 * both LLP64) pads after `type` and after `time`.
 */
export interface WinInputLayout {
  size: number;
  type: number;
  ki: number;
  wVk: number;
  wScan: number;
  dwFlags: number;
  time: number;
  dwExtraInfo: number;
  pointerSize: 4 | 8;
}

export function inputLayoutForArch(arch: string): WinInputLayout | null {
  if (arch === "x64" || arch === "arm64") {
    return {
      size: 40,
      type: 0,
      ki: 8,
      wVk: 8,
      wScan: 10,
      dwFlags: 12,
      time: 16,
      dwExtraInfo: 24,
      pointerSize: 8,
    };
  }
  if (arch === "ia32") {
    return {
      size: 28,
      type: 0,
      ki: 4,
      wVk: 4,
      wScan: 6,
      dwFlags: 8,
      time: 12,
      dwExtraInfo: 16,
      pointerSize: 4,
    };
  }
  return null;
}

/** Packs keystrokes into the `INPUT[]` buffer SendInput reads. */
export function encodeKeyboardInputs(
  strokes: readonly WinKeyStroke[],
  layout: WinInputLayout
): Buffer {
  const buffer = Buffer.alloc(layout.size * strokes.length);
  strokes.forEach((stroke, index) => {
    const base = index * layout.size;
    let flags = 0;
    if (stroke.up) flags |= KEYEVENTF_KEYUP;
    if (stroke.extended) flags |= KEYEVENTF_EXTENDEDKEY;
    buffer.writeUInt32LE(INPUT_KEYBOARD, base + layout.type);
    buffer.writeUInt16LE(stroke.vk, base + layout.wVk);
    buffer.writeUInt16LE(stroke.scan & 0xffff, base + layout.wScan);
    buffer.writeUInt32LE(flags, base + layout.dwFlags);
    buffer.writeUInt32LE(0, base + layout.time);
    // dwExtraInfo stays 0, and Buffer.alloc already zeroed the padding.
  });
  return buffer;
}

/** Ctrl down, V down, V up, Ctrl up. */
export function controlVStrokes(
  scanFor: (vk: number) => number
): WinKeyStroke[] {
  const control = { vk: VK.CONTROL, scan: scanFor(VK.CONTROL) };
  const v = { vk: VK.V, scan: scanFor(VK.V) };
  return [
    { ...control, up: false },
    { ...v, up: false },
    { ...v, up: true },
    { ...control, up: true },
  ];
}

export interface ModifierReleaseOptions {
  isDown: (vk: number) => boolean;
  timeoutMs: number;
  pollMs: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  vks?: readonly number[];
}

/**
 * Resolves true once no modifier is physically held, or false after the
 * timeout. A held Shift/Alt/Win would turn our Ctrl+V into another chord.
 */
export async function waitForModifiersReleased(
  options: ModifierReleaseOptions
): Promise<boolean> {
  const now = options.now ?? Date.now;
  const sleep =
    options.sleep ??
    ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const vks = options.vks ?? PASTE_BLOCKING_VKS;
  const deadline = now() + options.timeoutMs;

  for (;;) {
    if (!vks.some((vk) => options.isDown(vk))) return true;
    if (now() >= deadline) return false;
    await sleep(options.pollMs);
  }
}
