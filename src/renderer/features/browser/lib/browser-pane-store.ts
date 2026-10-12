import { useSyncExternalStore } from "react";

const OPEN_KEY = "collabute.browser.pane-open";
const FRACTION_KEY = "collabute.browser.pane-fraction";

/** Share of the split the browser takes by default. */
export const DEFAULT_BROWSER_FRACTION = 0.55;
export const MIN_CHAT_WIDTH = 360;
export const MIN_BROWSER_WIDTH = 420;

/**
 * Keeps the browser's share of the split inside both minimum widths. When
 * the container can't fit both minimums, the split stays proportional.
 */
export function clampBrowserFraction(
  fraction: number,
  containerWidth: number,
  minChat = MIN_CHAT_WIDTH,
  minBrowser = MIN_BROWSER_WIDTH
): number {
  const safe = Number.isFinite(fraction) ? fraction : DEFAULT_BROWSER_FRACTION;
  if (!(containerWidth > 0) || containerWidth < minChat + minBrowser) {
    return Math.min(0.85, Math.max(0.15, safe));
  }
  const min = minBrowser / containerWidth;
  const max = 1 - minChat / containerWidth;
  return Math.min(max, Math.max(min, safe));
}

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage can be full or disabled; the pane still works for this session.
  }
}

function readFraction(): number {
  const stored = Number(readStorage(FRACTION_KEY));
  return stored > 0 && stored < 1 ? stored : DEFAULT_BROWSER_FRACTION;
}

let paneOpen = readStorage(OPEN_KEY) === "true";
let browserFraction = readFraction();
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setBrowserPaneOpen(open: boolean): void {
  if (paneOpen === open) return;
  paneOpen = open;
  writeStorage(OPEN_KEY, String(open));
  emit();
}

export function toggleBrowserPane(): void {
  setBrowserPaneOpen(!paneOpen);
}

/** Updates the split live; pass `persist` once the drag ends. */
export function setBrowserFraction(fraction: number, persist = false): void {
  browserFraction = fraction;
  if (persist) writeStorage(FRACTION_KEY, fraction.toFixed(4));
  emit();
}

export function useBrowserPaneOpen(): boolean {
  return useSyncExternalStore(subscribe, () => paneOpen);
}

export function useBrowserFraction(): number {
  return useSyncExternalStore(subscribe, () => browserFraction);
}
