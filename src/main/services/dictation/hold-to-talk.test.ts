import { describe, expect, it } from "bun:test";
import { createDictationKeyDetector } from "./hold-to-talk";

const down = (at: number) => ({ at, commandDown: true, otherKey: false });
const up = (at: number) => ({ at, commandDown: false, otherKey: false });
const other = (at: number) => ({ at, commandDown: true, otherKey: true });
const resyncUp = (at: number) => ({ ...up(at), resync: true });
const resyncDown = (at: number) => ({ ...down(at), resync: true });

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

  it("forgets an armed press after a tap", () => {
    const keys = createDictationKeyDetector(() => true);
    keys.push(down(0), false);
    keys.push(up(100), false);
    expect(keys.fire(300, false)).toBeNull();
  });

  it("cancels a pending hold when a missed let-go is read back", () => {
    const keys = createDictationKeyDetector(() => true);
    keys.push(down(0), false);
    expect(keys.push(resyncUp(200), false)).toBeNull();
    expect(keys.fire(250, false)).toBeNull();
  });

  it("discards, never pastes, a hold whose let-go was read back", () => {
    const keys = createDictationKeyDetector(() => true);
    keys.push(down(0), false);
    keys.fire(250, false);
    expect(keys.push(resyncUp(5_000), true)).toBe("discard");
  });

  it("does not count a read-back let-go as a tap", () => {
    const keys = createDictationKeyDetector(() => true);
    keys.push(down(0), false);
    keys.push(up(60), false);
    keys.push(down(150), false);
    expect(keys.push(resyncUp(200), false)).toBeNull();
    keys.push(down(0), true);
    expect(keys.push(resyncUp(50), true)).toBeNull();
  });

  it("neither holds nor taps on a press it only read back", () => {
    const keys = createDictationKeyDetector(() => true);
    expect(keys.push(resyncDown(0), false)).toBeNull();
    expect(keys.fire(1_000, false)).toBeNull();
    expect(keys.push(up(1_050), false)).toBeNull();
  });

  it("reset forgets a held key and reports a talking hold", () => {
    const keys = createDictationKeyDetector(() => true);
    keys.push(down(0), false);
    keys.fire(250, false);
    expect(keys.reset()).toBe(true);
    expect(keys.push(up(2_000), false)).toBeNull();
    expect(keys.reset()).toBe(false);
    keys.push(down(3_000), false);
    expect(keys.reset()).toBe(false);
    expect(keys.fire(3_250, false)).toBeNull();
    expect(keys.push(down(4_000), false)).toBe("arm");
  });
});
