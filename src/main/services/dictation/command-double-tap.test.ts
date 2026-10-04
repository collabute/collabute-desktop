import { describe, expect, it } from "bun:test";
import { createCommandDoubleTapDetector } from "./command-double-tap";

const down = (at: number) => ({ at, commandDown: true, otherKey: false });
const up = (at: number) => ({ at, commandDown: false, otherKey: false });
const other = (at: number) => ({ at, commandDown: true, otherKey: true });

describe("createCommandDoubleTapDetector", () => {
  it("toggles on two short Command taps", () => {
    const detector = createCommandDoubleTapDetector();
    expect(detector.push(down(0))).toBeNull();
    expect(detector.push(up(80))).toBeNull();
    expect(detector.push(down(200))).toBeNull();
    expect(detector.push(up(260))).toBe("toggle");
  });

  it("ignores a Command chord", () => {
    const detector = createCommandDoubleTapDetector();
    expect(detector.push(down(0))).toBeNull();
    expect(detector.push(other(40))).toBeNull();
    expect(detector.push(up(90))).toBeNull();
    expect(detector.push(down(180))).toBeNull();
    expect(detector.push(up(240))).toBeNull();
  });

  it("ignores a held Command key", () => {
    const detector = createCommandDoubleTapDetector();
    expect(detector.push(down(0))).toBeNull();
    expect(detector.push(up(400))).toBeNull();
    expect(detector.push(down(500))).toBeNull();
    expect(detector.push(up(560))).toBeNull();
  });

  it("clears a pending tap when the next press is a hold", () => {
    const detector = createCommandDoubleTapDetector();
    expect(detector.push(down(0))).toBeNull();
    expect(detector.push(up(70))).toBeNull();
    expect(detector.push(down(150))).toBeNull();
    expect(detector.push(up(600))).toBeNull();
  });
});
