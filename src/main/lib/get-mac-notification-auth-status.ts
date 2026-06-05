import { getNotificationPermissionStatus } from "@ban-dal/os-bridge";
import type { PermissionStatus } from "../../shared/types";
import { mapMacNotificationAuthStatus } from "./map-mac-notification-auth-status";

export function readMacNotificationPermissionStatus(): PermissionStatus {
  if (process.platform !== "darwin") {
    return "unknown";
  }

  try {
    const status = getNotificationPermissionStatus();
    return mapMacNotificationAuthStatus(status);
  } catch (error) {
    console.warn(
      "[Permissions] Failed to read macOS notification authorization:",
      error
    );
    return "unknown";
  }
}
