import type { BrowserAPI } from "@shared/types/browser";

/**
 * The built-in browser bridge (`window.collabute.browser`), or null outside
 * Electron (tests, storybook previews).
 */
export function getBrowserApi(): BrowserAPI | null {
  if (typeof window === "undefined") return null;
  return window.collabute?.browser ?? null;
}
