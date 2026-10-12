import { describe, expect, it } from "bun:test";
import {
  clampBrowserFraction,
  DEFAULT_BROWSER_FRACTION,
} from "./browser-pane-store";

describe("clampBrowserFraction", () => {
  it("keeps both sides above their minimum widths", () => {
    // 1200px: browser ≥ 420 (0.35), chat ≥ 360 (≤ 0.7).
    expect(clampBrowserFraction(0.55, 1200)).toBe(0.55);
    expect(clampBrowserFraction(0.1, 1200)).toBeCloseTo(0.35);
    expect(clampBrowserFraction(0.95, 1200)).toBeCloseTo(0.7);
  });

  it("stays proportional when the container can't fit both minimums", () => {
    expect(clampBrowserFraction(0.55, 600)).toBe(0.55);
    expect(clampBrowserFraction(0.99, 600)).toBe(0.85);
    expect(clampBrowserFraction(0.55, 0)).toBe(0.55);
  });

  it("falls back to the default for bad input", () => {
    expect(clampBrowserFraction(Number.NaN, 1200)).toBe(
      DEFAULT_BROWSER_FRACTION
    );
  });
});
