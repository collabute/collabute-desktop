import { describe, expect, it } from "bun:test";
import { shouldSyncDeviceTimezone } from "./should-sync-device-timezone";

describe("shouldSyncDeviceTimezone", () => {
  it("detects the device timezone when the profile has never stored one", () => {
    expect(shouldSyncDeviceTimezone(null, "Asia/Dubai")).toBe(true);
    expect(shouldSyncDeviceTimezone(undefined, "Asia/Dubai")).toBe(true);
  });

  it("preserves every explicit timezone override, including UTC", () => {
    expect(shouldSyncDeviceTimezone("Europe/London", "Asia/Dubai")).toBe(false);
    expect(shouldSyncDeviceTimezone("UTC", "Asia/Dubai")).toBe(false);
  });

  it("does nothing when the device timezone cannot be detected", () => {
    expect(shouldSyncDeviceTimezone(null, null)).toBe(false);
  });
});
