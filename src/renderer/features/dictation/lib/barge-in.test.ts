import { describe, expect, it } from "bun:test";
import { isBargeIn, stripEcho, userWordsOver } from "./barge-in";

const spoken =
  "You have three meetings tomorrow. The design review clashes with your one on one at 2pm.";

describe("talking over Sarah", () => {
  it("ignores her own voice leaking into the mic", () => {
    expect(isBargeIn("three meetings tomorrow the design review", spoken)).toBe(
      false
    );
    expect(userWordsOver("The design review clashes", spoken)).toEqual([]);
  });

  it("stops for the user's own words", () => {
    expect(isBargeIn("move the design review to Friday", spoken)).toBe(true);
    expect(isBargeIn("Actually cancel", spoken)).toBe(true);
  });

  it("stops for a single stop word", () => {
    expect(isBargeIn("Wait", spoken)).toBe(true);
    expect(isBargeIn("Stop.", spoken)).toBe(true);
  });

  it("needs more than one stray word", () => {
    expect(isBargeIn("um", spoken)).toBe(false);
  });

  it("drops leaked words from the start of the request", () => {
    expect(
      stripEcho("clashes with your one on one. Move it to Friday", spoken)
    ).toBe("Move it to Friday");
    expect(stripEcho("Move it to Friday", spoken)).toBe("Move it to Friday");
  });
});
