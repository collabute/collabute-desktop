import type { PermissionStatus } from "../../shared/types";

export function mapMacNotificationAuthStatus(
  macStatus: string | null | undefined
): PermissionStatus {
  const normalized = macStatus?.trim().toLowerCase();

  switch (normalized) {
    case "authorized":
    case "provisional":
    case "granted":
    case "limited":
      return "granted";
    case "not determined":
    case "not-determined":
      return "not-determined";
    case "denied":
      return "denied";
    case "restricted":
      return "restricted";
    case "unsupported":
    case "unknown":
      return "unknown";
    default:
      return "unknown";
  }
}
