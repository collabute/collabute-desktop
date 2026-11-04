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
}

export interface WinKeyStateConfig {
  /** Keys of the chosen shortcut modifier. */
  targetVks: readonly number[];
  /** Every modifier key; these never count as "another key". */
  modifierVks: readonly number[];
  /** Test-only: treat injected input as real so a smoke test can drive the tap. */
  includeInjected: boolean;
  /** Test-only: report filtered injected events (modifier codes only). */
  reportInjected: boolean;
}

export type WinTapSignal =
  | {
      type: "command";
      down: boolean;
      /**
       * Set on a press that follows a release the hook never saw (the key
       * went up on the secure desktop). The listener reports the missed
       * release first, so the double-tap detector starts a fresh press.
       */
      missedUp?: true;
    }
  | { type: "other" }
  | { type: "injected"; vkCode: number; down: boolean };

export interface WinKeyState {
  push: (event: WinKeyEvent) => WinTapSignal | null;
}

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
 * already looks held. Every other event costs no native call.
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

  const target = new Set(config.targetVks);
  const modifiers = new Set(config.modifierVks);
  const held = new Set<number>();

  // Drops held keys the OS says are up. Never asks about `except`: the key in
  // the current event hasn't reached the async key state yet.
  const dropReleased = (except: number) => {
    if (!isKeyDown) return;
    // Deleting the current entry while iterating a Set is safe.
    for (const vk of held) {
      if (vk === except) continue;
      let down = true;
      try {
        down = isKeyDown(vk);
      } catch {
        down = true;
      }
      if (!down) held.delete(vk);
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

      if (target.has(vk)) {
        let missedUp = false;
        if (down && held.size > 0 && isKeyDown) {
          if (held.has(vk)) {
            // Auto-repeat: the OS already had this key down before this event.
            let repeat = true;
            try {
              repeat = isKeyDown(vk);
            } catch {
              repeat = true;
            }
            if (repeat) return null;
            // It was up: its release happened where the hook couldn't see it.
            held.delete(vk);
          }
          dropReleased(vk);
          missedUp = held.size === 0;
        }
        const wasHeld = held.size > 0;
        if (down) held.add(vk);
        else held.delete(vk);
        const isHeld = held.size > 0;
        // Auto-repeat and the second side of a left+right press change nothing.
        if (isHeld === wasHeld) return null;
        return missedUp
          ? { type: "command", down: isHeld, missedUp: true }
          : { type: "command", down: isHeld };
      }

      if (modifiers.has(vk)) return null;
      if (!down || held.size === 0) return null;
      dropReleased(vk);
      // Every held key was let go out of our sight: report that release now.
      if (held.size === 0) return { type: "command", down: false };
      return { type: "other" };
    },
  };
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
