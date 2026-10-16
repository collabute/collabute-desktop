import { shell, systemPreferences } from "electron";

const ACCESSIBILITY_SETTINGS_URL =
  "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility";

/**
 * Asks macOS for Accessibility access. macOS shows its own prompt only the
 * first time, so also open the Accessibility pane to keep the request from
 * doing nothing on later tries. Returns whether access is already granted.
 */
export function requestMacAccessibility(): boolean {
  if (systemPreferences.isTrustedAccessibilityClient(true)) return true;
  void shell.openExternal(ACCESSIBILITY_SETTINGS_URL);
  return false;
}
