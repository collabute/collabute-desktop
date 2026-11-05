/**
 * The real dependencies for WindowsVoiceKeys and FlowChord: Electron's
 * globalShortcut, the WH_KEYBOARD_LL hook and GetAsyncKeyState. The app and
 * the Windows HUD smoke test both build them here, so the smoke test
 * registers Flow's chord through the same code path the app does.
 */
import { globalShortcut } from "electron";
import { acceleratorKeyVk } from "./flow-chord";
import { startWinKeyTap } from "./win-key-tap";
import { loadWinUser32 } from "./win-user32";
import type { WindowsVoiceKeysDeps } from "./windows-voice-keys";

export function createWindowsVoiceKeysDeps(): WindowsVoiceKeysDeps {
  return {
    startKeyTap: startWinKeyTap,
    register: (accelerator, onPress) =>
      globalShortcut.register(accelerator, onPress),
    unregister: (accelerator) => globalShortcut.unregister(accelerator),
    keyDown: (accelerator) => {
      const vk = acceleratorKeyVk(accelerator);
      const user32 = vk === null ? null : loadWinUser32();
      if (vk === null || !user32) return null;
      try {
        return user32.isKeyDown(vk);
      } catch {
        return null;
      }
    },
    now: () => Date.now(),
    setInterval: (run, ms) => setInterval(run, ms),
    clearInterval: (handle) =>
      clearInterval(handle as ReturnType<typeof setInterval>),
    log: (message, error) =>
      error === undefined ? console.log(message) : console.warn(message, error),
    warn: (message) => console.warn(message),
  };
}
