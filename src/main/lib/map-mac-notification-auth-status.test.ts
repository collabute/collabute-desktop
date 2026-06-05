import { describe, expect, it } from "bun:test";
import { mapMacNotificationAuthStatus } from "./map-mac-notification-auth-status";

describe("mapMacNotificationAuthStatus", () => {
  it("maps authorized to granted", () => {
    expect(mapMacNotificationAuthStatus("authorized")).toBe("granted");
  });

  it("maps provisional to granted", () => {
    expect(mapMacNotificationAuthStatus("provisional")).toBe("granted");
  });

  it("maps not determined to not-determined", () => {
    expect(mapMacNotificationAuthStatus("not determined")).toBe(
      "not-determined"
    );
  });

  it("maps denied to denied", () => {
    expect(mapMacNotificationAuthStatus("denied")).toBe("denied");
  });

  it("maps restricted to restricted", () => {
    expect(mapMacNotificationAuthStatus("restricted")).toBe("restricted");
  });

  it("maps os-bridge statuses", () => {
    expect(mapMacNotificationAuthStatus("granted")).toBe("granted");
    expect(mapMacNotificationAuthStatus("not-determined")).toBe(
      "not-determined"
    );
    expect(mapMacNotificationAuthStatus("limited")).toBe("granted");
    expect(mapMacNotificationAuthStatus("unsupported")).toBe("unknown");
    expect(mapMacNotificationAuthStatus("unknown")).toBe("unknown");
  });

  it("maps unknown values to unknown", () => {
    expect(mapMacNotificationAuthStatus("")).toBe("unknown");
    expect(mapMacNotificationAuthStatus(undefined)).toBe("unknown");
    expect(mapMacNotificationAuthStatus("unexpected")).toBe("unknown");
  });

  it("normalizes casing and whitespace", () => {
    expect(mapMacNotificationAuthStatus("  Authorized  ")).toBe("granted");
    expect(mapMacNotificationAuthStatus("NOT DETERMINED")).toBe(
      "not-determined"
    );
  });
});
