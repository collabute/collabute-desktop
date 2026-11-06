import {
  controlVStrokes,
  encodeKeyboardInputs,
  inputLayoutForArch,
  VK,
  waitForModifiersReleased,
} from "./win-input";
import { INTEGRITY, loadWinUser32, type WinUser32 } from "./win-user32";

/** How long the user may keep a modifier held before we give up and copy. */
const MODIFIER_RELEASE_TIMEOUT_MS = 1_500;
const MODIFIER_POLL_MS = 15;

export interface PostControlVOptions {
  native?: WinUser32 | null;
  arch?: string;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  timeoutMs?: number;
}

/**
 * True when Windows would silently drop our keystrokes into the front window.
 * UIPI blocks SendInput into a process of a higher integrity level (an app run
 * as administrator), and neither SendInput's return value nor GetLastError
 * shows it, so a paste would "succeed", the clipboard restore would then
 * overwrite the text, and the user's words would be gone. When in doubt we
 * call it blocked, because a wrong "blocked" only costs a manual paste:
 * - the front process's token can't be read: blocked, unless we run at System
 *   level or above, where nothing outranks us;
 * - our own token can't be read: we assume Low, so any front app above Low
 *   counts as above us;
 * - any exception: blocked.
 */
export function foregroundIsAboveUs(native: WinUser32): boolean {
  try {
    const target = native.foregroundIntegrity();
    // Nothing in front: there is no window for UIPI to protect.
    if (target === null) return false;
    const own = native.ownIntegrity() ?? INTEGRITY.LOW;
    if (target === "unknown") return own < INTEGRITY.SYSTEM;
    return target > own;
  } catch {
    return true;
  }
}

/**
 * Sends Ctrl+V to the focused window with SendInput. It first waits until no
 * modifier is physically held, so a held Shift, Alt or Win can't turn it into
 * another chord. Returns false when it couldn't paste; the caller falls back to
 * "copied" and leaves the text on the clipboard. SendInput needs no
 * permission, but Windows silently blocks it into windows of a higher
 * integrity level (an elevated app), so that case doesn't send at all.
 */
export async function postControlV(
  options: PostControlVOptions = {}
): Promise<boolean> {
  const native =
    options.native === undefined ? loadWinUser32() : options.native;
  if (!native) return false;

  const layout = inputLayoutForArch(options.arch ?? process.arch);
  if (!layout) return false;

  const released = await waitForModifiersReleased({
    isDown: native.isKeyDown,
    timeoutMs: options.timeoutMs ?? MODIFIER_RELEASE_TIMEOUT_MS,
    pollMs: MODIFIER_POLL_MS,
    sleep: options.sleep,
    now: options.now,
  });
  if (!released) {
    console.warn("[Dictation] paste skipped: a modifier key is still held");
    return false;
  }

  // Checked last, right before sending, so it sees the window that gets it.
  if (foregroundIsAboveUs(native)) {
    console.warn(
      "[Dictation] paste skipped: the front app runs elevated, so Windows would drop Ctrl+V"
    );
    return false;
  }

  const strokes = controlVStrokes(native.scanCodeFor);
  const sent = native.sendInput(
    encodeKeyboardInputs(strokes, layout),
    strokes.length,
    layout.size
  );
  if (sent === strokes.length) return true;

  // A partial send may leave our V or Ctrl down; let them go before giving up.
  if (sent > 0) {
    const release = [VK.V, VK.CONTROL].map((vk) => ({
      vk,
      scan: native.scanCodeFor(vk),
      up: true,
    }));
    native.sendInput(
      encodeKeyboardInputs(release, layout),
      release.length,
      layout.size
    );
  }
  return false;
}
