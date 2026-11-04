import {
  controlVStrokes,
  encodeKeyboardInputs,
  inputLayoutForArch,
  VK,
  waitForModifiersReleased,
} from "./win-input";
import { loadWinUser32, type WinUser32 } from "./win-user32";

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
 * Sends Ctrl+V to the focused window with SendInput. It first waits until no
 * modifier is physically held, so a held Shift, Alt or Win can't turn it into
 * another chord. Returns false when it couldn't paste; the caller falls back to
 * "copied". SendInput needs no permission, though Windows silently blocks it
 * into windows of a higher integrity level (an elevated app).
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
