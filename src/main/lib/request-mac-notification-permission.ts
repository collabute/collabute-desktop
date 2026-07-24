import type { PermissionStatus } from "../../shared/types";
import { loadOsBridge } from "./load-os-bridge";
import { mapMacNotificationAuthStatus } from "./map-mac-notification-auth-status";

/**
 * Performs the real macOS notification authorization request via
 * `UNUserNotificationCenter.requestAuthorization`. The OS shows its own prompt
 * (only when the status is not-determined) and this returns the user's resolved
 * decision — so callers get the actual granted/denied result, not a guess.
 */
export function requestMacNotificationPermission(): PermissionStatus {
  if (process.platform !== "darwin") {
    return "unknown";
  }

  const bridge = loadOsBridge();
  if (!bridge) {
    return "unknown";
  }

  try {
    const status = bridge.requestMacNotificationPermission();
    return mapMacNotificationAuthStatus(status);
  } catch (error) {
    console.warn(
      "[Permissions] Failed to request macOS notification authorization:",
      error
    );
    return "unknown";
  }
}
