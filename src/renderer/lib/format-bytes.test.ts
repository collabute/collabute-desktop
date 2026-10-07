import { describe, expect, it } from "bun:test";
import { formatByteProgress, formatBytes } from "./format-bytes";

describe("formatBytes", () => {
  it("returns 0 B for empty or invalid input", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(-5)).toBe("0 B");
    expect(formatBytes(Number.NaN)).toBe("0 B");
  });

  it("keeps whole bytes without decimals", () => {
    expect(formatBytes(512)).toBe("512 B");
  });

  it("uses one decimal for small scaled values", () => {
    expect(formatBytes(13_002_342)).toBe("12.4 MB");
  });

  it("drops decimals once the value reaches three digits", () => {
    expect(formatBytes(150 * 1024 * 1024)).toBe("150 MB");
  });

  it("caps at the largest unit", () => {
    expect(formatBytes(2 * 1024 ** 4)).toBe("2048 GB");
  });
});

describe("formatByteProgress", () => {
  it("shares the unit when both sides match", () => {
    expect(formatByteProgress(13_002_342, 90_282_803)).toBe("12.4 / 86.1 MB");
  });

  it("keeps both units when they differ", () => {
    expect(formatByteProgress(512 * 1024, 90_282_803)).toBe("512 KB / 86.1 MB");
  });
});
