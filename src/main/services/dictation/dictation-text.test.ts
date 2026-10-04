import { describe, expect, it } from "bun:test";
import { normalizeDictationText } from "./dictation-text";

describe("normalizeDictationText", () => {
  it("trims spoken text", () => {
    expect(normalizeDictationText("  hello there  ")).toBe("hello there");
  });

  it("drops an empty transcript", () => {
    expect(normalizeDictationText("   ")).toBeNull();
  });

  it("caps a very long transcript", () => {
    expect(normalizeDictationText("a".repeat(20_050))?.length).toBe(20_000);
  });
});
