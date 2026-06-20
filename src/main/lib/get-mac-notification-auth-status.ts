import type { NotificationPermissionStatus } from "@ban-dal/os-bridge";
import type { PermissionStatus } from "../../shared/types";
import { mapMacNotificationAuthStatus } from "./map-mac-notification-auth-status";

type OsBridgeModule = {
  getNotificationPermissionStatus: () => NotificationPermissionStatus;
};

let cachedOsBridge: OsBridgeModule | null | undefined;

function loadOsBridge(): OsBridgeModule | null {
  if (cachedOsBridge !== undefined) {
    return cachedOsBridge;
  }

  try {
    const bridge = require("@ban-dal/os-bridge") as Partial<OsBridgeModule>;
    if (typeof bridge.getNotificationPermissionStatus !== "function") {
      cachedOsBridge = null;
      return null;
    }
    cachedOsBridge = {
      getNotificationPermissionStatus: bridge.getNotificationPermissionStatus,
    };
    return cachedOsBridge;
  } catch (error) {
    console.warn("[Permissions] macOS notification bridge unavailable:", error);
    cachedOsBridge = null;
    return null;
  }
}

export function readMacNotificationPermissionStatus(): PermissionStatus {
  if (process.platform !== "darwin") {
    return "unknown";
  }

  const bridge = loadOsBridge();
  if (!bridge) {
    return "unknown";
  }

  try {
    const status = bridge.getNotificationPermissionStatus();
    return mapMacNotificationAuthStatus(status);
  } catch (error) {
    console.warn(
      "[Permissions] Failed to read macOS notification authorization:",
      error
    );
    return "unknown";
  }
}
