import { describe, expect, it } from "bun:test";
import { deviceTimeZone } from "./device-time-zone";

describe("deviceTimeZone", () => {
  it("returns the system IANA zone", () => {
    const zone = deviceTimeZone();
    expect(typeof zone).toBe("string");
    expect(() => new Intl.DateTimeFormat("en-US", { timeZone: zone })).not.toThrow();
  });
});
