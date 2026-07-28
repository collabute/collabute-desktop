import type { PermissionStatus } from "../../shared/types";
import { loadOsBridge } from "./load-os-bridge";
import { mapMacNotificationAuthStatus } from "./map-mac-notification-auth-status";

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
