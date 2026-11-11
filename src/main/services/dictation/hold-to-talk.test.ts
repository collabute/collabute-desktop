import { describe, expect, it } from "bun:test";
import { createDictationKeyDetector } from "./hold-to-talk";

const down = (at: number) => ({ at, commandDown: true, otherKey: false });
const up = (at: number) => ({ at, commandDown: false, otherKey: false });
const other = (at: number) => ({ at, commandDown: true, otherKey: true });

describe("createDictationKeyDetector", () => {
  it("starts on a hold and pastes on release", () => {
    const keys = createDictationKeyDetector(() => true);
    expect(keys.push(down(0), false)).toBe("arm");
    expect(keys.fire(250, false)).toBe("hold");
    expect(keys.push(up(1_500), true)).toBe("release");
  });

  it("discards a hold let go right after it started", () => {
    const keys = createDictationKeyDetector(() => true);
    keys.push(down(0), false);
    expect(keys.fire(250, false)).toBe("hold");
    expect(keys.push(up(600), true)).toBe("discard");
  });

  it("treats a short hold as a tap, so a double-tap still starts hands-free", () => {
    const keys = createDictationKeyDetector(() => true);
    expect(keys.push(down(0), false)).toBe("arm");
    expect(keys.push(up(200), false)).toBeNull();
    expect(keys.fire(250, false)).toBeNull();
    expect(keys.push(down(400), false)).toBe("arm");
    expect(keys.push(up(460), false)).toBe("start");
    expect(keys.fire(650, false)).toBeNull();
  });

  it("does not start from an earlier press's timer", () => {
    const keys = createDictationKeyDetector(() => true);
    keys.push(down(0), false);
    keys.push(up(100), false);
    keys.push(down(200), false);
    expect(keys.fire(250, false)).toBeNull();
    expect(keys.fire(450, false)).toBe("hold");
  });

  it("never starts while the modifier is used with another key", () => {
    const keys = createDictationKeyDetector(() => true);
    keys.push(down(0), false);
    expect(keys.push(other(100), false)).toBeNull();
    expect(keys.fire(250, false)).toBeNull();
    expect(keys.push(up(900), false)).toBeNull();
  });

  it("cancels a pending hold when another key comes after it was armed", () => {
    const keys = createDictationKeyDetector(() => true);
    keys.push(down(0), false);
    keys.push(other(240), false);
    expect(keys.fire(250, false)).toBeNull();
    expect(keys.fire(1_000, false)).toBeNull();
  });

  it("keeps talking when another key comes during a hold", () => {
    const keys = createDictationKeyDetector(() => true);
    keys.push(down(0), false);
    keys.fire(250, false);
    expect(keys.push(other(800), true)).toBeNull();
    expect(keys.push(up(1_500), true)).toBe("release");
  });

  it("finishes hands-free on one tap and ignores a hold while listening", () => {
    const keys = createDictationKeyDetector(() => true);
    keys.push(down(0), false);
    keys.push(up(60), false);
    keys.push(down(200), false);
    expect(keys.push(up(260), false)).toBe("start");
    expect(keys.push(down(1_000), true)).toBeNull();
    expect(keys.fire(1_250, true)).toBeNull();
    expect(keys.push(up(2_000), true)).toBeNull();
    expect(keys.push(down(2_500), true)).toBeNull();
    expect(keys.push(up(2_560), true)).toBe("stop");
  });

  it("ignores a chord while hands-free", () => {
    const keys = createDictationKeyDetector(() => true);
    keys.push(down(0), true);
    keys.push(other(40), true);
    expect(keys.push(up(90), true)).toBeNull();
  });

  it("does not count a hold's release toward a double-tap", () => {
    const keys = createDictationKeyDetector(() => true);
    keys.push(down(0), false);
    keys.fire(250, false);
    keys.push(up(1_000), true);
    keys.push(down(1_100), false);
    expect(keys.push(up(1_150), false)).toBeNull();
  });

  it("is double-tap only with hold off", () => {
    const keys = createDictationKeyDetector(() => false);
    expect(keys.push(down(0), false)).toBeNull();
    expect(keys.fire(1_000, false)).toBeNull();
    expect(keys.push(up(1_200), false)).toBeNull();
    keys.push(down(2_000), false);
    keys.push(up(2_270), false);
    keys.push(down(2_400), false);
    expect(keys.push(up(2_470), false)).toBe("start");
  });
});
