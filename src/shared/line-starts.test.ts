import { describe, expect, it } from "bun:test";
import { LineStarts } from "./line-starts";

describe("LineStarts", () => {
  it("dates a line from when speech began, the cut-in moment included", () => {
    const lines = new LineStarts();
    // The user cuts in at 100; the server hears speech start at 120.
    lines.began(100);
    lines.began(120);
    expect(lines.finished(400)).toBe(100);
    // The next line starts on its own.
    lines.began(500);
    expect(lines.finished(700)).toBe(500);
    // No start seen: the line counts from when it was done.
    expect(lines.finished(900)).toBe(900);
    lines.began(1_000);
    lines.reset();
    expect(lines.finished(1_100)).toBe(1_100);
  });

  it("pairs starts and transcripts by item id, and a cut-in with the next item", () => {
    const lines = new LineStarts();
    lines.began(100);
    lines.began(130, "item-1");
    lines.began(300, "item-2");
    expect(lines.finished(500, "item-2")).toBe(300);
    expect(lines.finished(520, "item-1")).toBe(100);
    expect(lines.finished(600, "unknown")).toBe(600);
  });

  it("never lets a cough's start date the next line", () => {
    const lines = new LineStarts();
    // A cough before the question ended: speech, then an empty transcript.
    lines.began(100, "cough");
    lines.discard("cough");
    lines.began(500, "yes");
    expect(lines.finished(700, "yes")).toBe(500);
    // The same without item ids.
    lines.began(100);
    lines.discard();
    lines.began(500);
    expect(lines.finished(700)).toBe(500);
  });

  it("falls back to the oldest start waiting when item ids don't match", () => {
    const lines = new LineStarts();
    lines.began(100, "item-a");
    // The transcript names another item, or none: still dated 100, not now.
    expect(lines.finished(900, "item-b")).toBe(100);
    lines.began(200, "item-c");
    expect(lines.finished(950)).toBe(200);
    // Nothing waiting: now.
    expect(lines.finished(990, "item-d")).toBe(990);
  });
});
