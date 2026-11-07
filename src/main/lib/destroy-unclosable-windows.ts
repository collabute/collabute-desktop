/** The parts of a BrowserWindow this needs, so tests can pass plain objects. */
export interface ClosableWindow {
  isDestroyed(): boolean;
  isClosable(): boolean;
  destroy(): void;
}

/**
 * Destroys every window made with `closable: false` (the dictation overlay,
 * the recording pill, the meeting prompts) and returns how many it destroyed.
 *
 * Restarting for an update closes every window before the app quits, and a
 * window that can't be closed cancels that, so the app hid its main window
 * and kept running instead of relaunching. A normal quit doesn't hit this
 * because `before-quit` destroys these windows first, but for an update
 * Electron fires `before-quit` only after every window has closed.
 */
export function destroyUnclosableWindows(
  windows: readonly ClosableWindow[]
): number {
  let destroyed = 0;
  for (const window of windows) {
    if (window.isDestroyed() || window.isClosable()) continue;
    window.destroy();
    destroyed += 1;
  }
  return destroyed;
}
