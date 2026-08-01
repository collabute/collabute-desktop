const FALLBACK_TIMEZONES = [
  "UTC",
  "America/Los_Angeles",
  "America/Denver",
  "America/Chicago",
  "America/New_York",
  "Europe/London",
  "Europe/Berlin",
  "Asia/Dubai",
  "Asia/Kolkata",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
];

export function getDeviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

export function getTimezoneOptions(deviceTimezone: string): string[] {
  let supported: string[] = [];

  try {
    supported = Intl.supportedValuesOf("timeZone");
  } catch {
    supported = FALLBACK_TIMEZONES;
  }

  return Array.from(new Set(["UTC", deviceTimezone, ...supported])).sort(
    (left, right) => {
      if (left === "UTC") return -1;
      if (right === "UTC") return 1;
      if (left === deviceTimezone) return -1;
      if (right === deviceTimezone) return 1;
      return left.localeCompare(right);
    }
  );
}
