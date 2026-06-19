import type { NotificationPermissionStatus } from "@ban-dal/os-bridge";
import type { PermissionStatus } from "../../shared/types";
import { mapMacNotificationAuthStatus } from "./map-mac-notification-auth-status";

type OsBridgeModule = {
  requestMacNotificationPermission: () => NotificationPermissionStatus;
};

let cachedOsBridge: OsBridgeModule | null | undefined;

function loadOsBridge(): OsBridgeModule | null {
  if (cachedOsBridge !== undefined) {
    return cachedOsBridge;
  }

  try {
    const bridge = require("@ban-dal/os-bridge") as Partial<OsBridgeModule>;
    if (typeof bridge.requestMacNotificationPermission !== "function") {
      cachedOsBridge = null;
      return null;
    }
    cachedOsBridge = {
      requestMacNotificationPermission: bridge.requestMacNotificationPermission,
    };
    return cachedOsBridge;
  } catch (error) {
    console.warn("[Permissions] macOS notification bridge unavailable:", error);
    cachedOsBridge = null;
    return null;
  }
}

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
