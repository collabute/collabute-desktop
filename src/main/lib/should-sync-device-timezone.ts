export function shouldSyncDeviceTimezone(
  existingTimezone: string | null | undefined,
  deviceTimezone: string | null
): boolean {
  return Boolean(deviceTimezone && !existingTimezone);
}
