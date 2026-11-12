import { describe, expect, it } from "bun:test";
import { createDictationTapDetector } from "./command-double-tap";

const down = (at: number) => ({ at, commandDown: true, otherKey: false });
const up = (at: number) => ({ at, commandDown: false, otherKey: false });
const other = (at: number) => ({ at, commandDown: true, otherKey: true });

describe("createDictationTapDetector", () => {
  it("starts on two short taps while idle", () => {
    const detector = createDictationTapDetector();
    expect(detector.push(down(0), false)).toBeNull();
    expect(detector.push(up(80), false)).toBeNull();
    expect(detector.push(down(200), false)).toBeNull();
    expect(detector.push(up(260), false)).toBe("start");
  });

  it("stops on one short tap while listening", () => {
    const detector = createDictationTapDetector();
    expect(detector.push(down(0), true)).toBeNull();
    expect(detector.push(up(80), true)).toBe("stop");
  });

  it("does not start on a single tap", () => {
    const detector = createDictationTapDetector();
    expect(detector.push(down(0), false)).toBeNull();
    expect(detector.push(up(80), false)).toBeNull();
  });

  it("ignores a chord", () => {
    const detector = createDictationTapDetector();
    expect(detector.push(down(0), true)).toBeNull();
    expect(detector.push(other(40), true)).toBeNull();
    expect(detector.push(up(90), true)).toBeNull();
  });

  it("ignores a held key", () => {
    const detector = createDictationTapDetector();
    expect(detector.push(down(0), true)).toBeNull();
    expect(detector.push(up(400), true)).toBeNull();
  });

  it("does not treat the tap that started dictation as a stop", () => {
    const detector = createDictationTapDetector();
    expect(detector.push(down(0), false)).toBeNull();
    expect(detector.push(up(80), false)).toBeNull();
    expect(detector.push(down(200), false)).toBeNull();
    expect(detector.push(up(260), false)).toBe("start");
    expect(detector.push(down(700), true)).toBeNull();
    expect(detector.push(up(760), true)).toBe("stop");
  });

  it("does not count a read-back let-go as a tap", () => {
    const detector = createDictationTapDetector();
    expect(detector.push(down(0), true)).toBeNull();
    expect(detector.push({ ...up(80), resync: true }, true)).toBeNull();
  });
});
