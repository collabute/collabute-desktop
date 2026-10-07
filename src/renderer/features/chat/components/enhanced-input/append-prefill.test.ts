import { describe, expect, it } from "bun:test";
import { appendPrefill } from "./append-prefill";

describe("appendPrefill", () => {
  it("keeps the blank line after a quote", () => {
    const quote = "> We should renew\n\n";
    expect(appendPrefill("", quote)).toBe("> We should renew\n\n");
  });

  it("appends after an existing draft", () => {
    expect(appendPrefill("Look at this", "> We should renew\n\n")).toBe(
      "Look at this\n\n> We should renew\n\n"
    );
  });

  it("does not add a second break when the draft already ends in a newline", () => {
    expect(appendPrefill("Look at this\n", "> line\n\n")).toBe(
      "Look at this\n> line\n\n"
    );
  });
});
