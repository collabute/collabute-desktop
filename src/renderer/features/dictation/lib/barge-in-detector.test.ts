import { describe, expect, it } from "bun:test";
import { BargeInDetector } from "./barge-in-detector";

const feed = (detector: BargeInDetector, levels: number[]) => levels.map((level) => detector.push(level));

describe("BargeInDetector", () => {
  it("stops Flow when the user talks over it, even with dips between syllables", () => {
    const detector = new BargeInDetector({ headphones: false });
    // Flow's echo alone for a second.
    expect(feed(detector, Array(25).fill(0.05)).some(Boolean)).toBe(false);
    // Speech at 0.25–0.4 with a dip: the old "every frame above 0.35" rule never fired.
    const result = feed(detector, [0.3, 0.38, 0.12, 0.33, 0.28]);
    expect(result.at(-1)).toBe(true);
  });

  it("doesn't mistake loud echo for the user", () => {
    const detector = new BargeInDetector({ headphones: false });
    // Speakers turned up: echo sits around 0.15 and wobbles.
    const levels = Array.from({ length: 75 }, (_, i) => 0.15 + 0.05 * Math.sin(i));
    expect(feed(detector, levels).some(Boolean)).toBe(false);
  });

  it("needs a couple of loud frames, not one click", () => {
    const detector = new BargeInDetector({ headphones: false });
    feed(detector, Array(10).fill(0.04));
    expect(feed(detector, [0.6, 0.04, 0.04, 0.04, 0.04, 0.04]).some(Boolean)).toBe(false);
  });

  it("is quicker with headphones (no echo)", () => {
    const detector = new BargeInDetector({ headphones: true });
    expect(feed(detector, [0.15, 0.2, 0.18]).at(-1)).toBe(true);
  });
});
