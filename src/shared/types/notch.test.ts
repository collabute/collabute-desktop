import { describe, expect, it } from "bun:test";
import { captionTail } from "./notch";

describe("captionTail", () => {
  it("keeps short text as is", () => {
    expect(captionTail("  hello   there ")).toBe("hello there");
  });

  it("keeps only the last words of long text", () => {
    expect(captionTail("one two three four five six", 3)).toBe(
      "…four five six"
    );
  });

  it("returns an empty caption for silence", () => {
    expect(captionTail("   ")).toBe("");
  });
});
