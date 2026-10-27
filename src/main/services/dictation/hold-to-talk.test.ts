import { describe, expect, it } from "bun:test";
import {
  createHoldToTalkDetector,
  HOLD_TO_TALK_START_MS,
} from "./hold-to-talk";

const down = (at: number) => ({ at, commandDown: true, otherKey: false });
const up = (at: number) => ({ at, commandDown: false, otherKey: false });
const other = (at: number) => ({ at, commandDown: true, otherKey: true });

describe("createHoldToTalkDetector", () => {
  it("starts after a hold and stops on release", () => {
    const detector = createHoldToTalkDetector();
    expect(detector.push(down(0))).toBe("arm");
    expect(detector.fire(HOLD_TO_TALK_START_MS)).toBe(true);
    expect(detector.push(up(2_000))).toBe("stop");
  });

  it("does not start on a short tap", () => {
    const detector = createHoldToTalkDetector();
    expect(detector.push(down(0))).toBe("arm");
    expect(detector.push(up(60))).toBe("disarm");
    expect(detector.fire(HOLD_TO_TALK_START_MS)).toBe(false);
  });

  it("does not start when the timer fires early", () => {
    const detector = createHoldToTalkDetector();
    detector.push(down(100));
    expect(detector.fire(120)).toBe(false);
  });

  it("does not start on a chord like fn+arrow", () => {
    const detector = createHoldToTalkDetector();
    detector.push(down(0));
    expect(detector.push(other(40))).toBe("disarm");
    expect(detector.fire(HOLD_TO_TALK_START_MS)).toBe(false);
    expect(detector.push(up(300))).toBe("disarm");
  });

  it("keeps listening when another key is pressed after starting", () => {
    const detector = createHoldToTalkDetector();
    detector.push(down(0));
    detector.fire(HOLD_TO_TALK_START_MS);
    expect(detector.push(other(500))).toBeNull();
    expect(detector.push(up(900))).toBe("stop");
  });

  it("ignores keys pressed while fn is up", () => {
    const detector = createHoldToTalkDetector();
    expect(detector.push(other(10))).toBeNull();
  });

  it("starts only once per hold", () => {
    const detector = createHoldToTalkDetector();
    detector.push(down(0));
    expect(detector.fire(HOLD_TO_TALK_START_MS)).toBe(true);
    expect(detector.fire(HOLD_TO_TALK_START_MS + 50)).toBe(false);
  });

  it("forgets a hold after reset", () => {
    const detector = createHoldToTalkDetector();
    detector.push(down(0));
    detector.fire(HOLD_TO_TALK_START_MS);
    detector.reset();
    expect(detector.push(up(500))).toBeNull();
  });
});
