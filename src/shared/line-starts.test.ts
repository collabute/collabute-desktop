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
});
