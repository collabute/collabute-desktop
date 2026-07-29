import { describe, expect, it } from "bun:test";
import {
  buildRequestWithPastedText,
  formatPastedTextContext,
  getPastedTextLabel,
  MAX_PASTED_TEXT_ATTACHMENTS,
  MAX_TOTAL_PASTED_TEXT_CHARACTERS,
  shouldCollapsePastedText,
} from "./pasted-text";

describe("pasted text", () => {
  it("keeps ordinary clipboard text in the text field", () => {
    expect(shouldCollapsePastedText("A normal short paste")).toBe(false);
  });

  it("collapses long or highly multiline clipboard text", () => {
    expect(shouldCollapsePastedText("A".repeat(800))).toBe(true);
    expect(
      shouldCollapsePastedText(
        ["one", "two", "three", "four", "five", "six", "seven", "eight"].join(
          "\n"
        )
      )
    ).toBe(true);
  });

  it("uses a readable, bounded first line as the card label", () => {
    const label = getPastedTextLabel(
      `  ${"Quarterly planning transcript ".repeat(4)}\nSecond line`
    );

    expect(label.length).toBeLessThanOrEqual(44);
    expect(label.startsWith("Quarterly planning transcript")).toBe(true);
    expect(label.endsWith("…")).toBe(true);
  });

  it("preserves the exact pasted body in its labeled context", () => {
    const text = "Speaker 1:  leading spaces\n\nSpeaker 2: trailing spaces  ";
    const formatted = formatPastedTextContext({
      label: "Meeting transcript",
      text,
    });

    expect(formatted).toContain(`\n${text}\n`);
  });

  it("uses ordered text parts and omits message so no pasted text is dropped", () => {
    const pastedText = "Transcript start\n" + "exact content\n".repeat(2_000);
    const result = buildRequestWithPastedText({
      message: "Add this meeting to the company brain.",
      parts: [{ type: "text", text: "Existing member context" }],
      pastedTexts: [{ label: "Transcript start", text: pastedText }],
    });

    expect(result.message).toBeUndefined();
    expect(result.parts?.[0]).toEqual({
      type: "text",
      text: "Add this meeting to the company brain.",
    });
    expect(result.parts?.[1]?.type).toBe("text");
    expect(
      (result.parts?.[1] as { type: "text"; text: string }).text
    ).toContain(`\n${pastedText}\n`);
    expect(result.parts?.[2]).toEqual({
      type: "text",
      text: "Existing member context",
    });
  });

  it("preserves the existing request shape when there is no pasted text", () => {
    expect(
      buildRequestWithPastedText({
        message: "Hello",
        parts: [],
      })
    ).toEqual({ message: "Hello", parts: undefined });
  });

  it("keeps the paste and file part budget inside the backend maximum", () => {
    const maximumDesktopParts = 1 + MAX_PASTED_TEXT_ATTACHMENTS + 5;

    expect(maximumDesktopParts).toBeLessThanOrEqual(10);
    expect(MAX_TOTAL_PASTED_TEXT_CHARACTERS).toBe(100_000);
  });
});
