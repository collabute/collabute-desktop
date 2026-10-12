import { describe, expect, it } from "bun:test";
import type { FillReviewField, FillReviewRequest } from "@shared/types/browser";
import {
  buildFillReviewResponse,
  choiceOptions,
  countChars,
  countToFill,
  countWords,
  fieldLimits,
  initialDrafts,
  normalizeCheckboxValue,
} from "./fill-review";

function field(
  overrides: Partial<FillReviewField> & { ref: string }
): FillReviewField {
  return {
    label: overrides.ref,
    kind: "text",
    proposed: "",
    current: "",
    ...overrides,
  };
}

const request: FillReviewRequest = {
  reviewId: "review-1",
  tabId: "tab-1",
  url: "https://apply.ycombinator.com/app",
  fields: [
    field({
      ref: "e1",
      kind: "textarea",
      proposed: "We help teams remember.",
      maxLength: 50,
    }),
    field({ ref: "e2", kind: "checkbox", proposed: "yes" }),
    field({ ref: "e3", kind: "text", proposed: "  " }),
    field({
      ref: "e4",
      kind: "select",
      proposed: "Winter 2027",
      options: ["Winter 2027", "Spring 2027"],
    }),
  ],
  refused: [{ ref: "e9", label: "Password", reason: "sensitive" }],
};

describe("counting", () => {
  it("counts words by whitespace runs", () => {
    expect(countWords("")).toBe(0);
    expect(countWords("   ")).toBe(0);
    expect(countWords(" one  two\nthree ")).toBe(3);
  });

  it("counts characters like maxlength does", () => {
    expect(countChars("abc")).toBe(3);
    expect(countChars("")).toBe(0);
  });

  it("flags values over their limits", () => {
    const limited = field({ ref: "x", maxLength: 5, wordLimit: 2 });
    expect(fieldLimits(limited, "hello")).toEqual({
      chars: 5,
      words: 1,
      overChars: false,
      overWords: false,
    });
    expect(fieldLimits(limited, "one two three")).toMatchObject({
      overChars: true,
      overWords: true,
    });
    expect(fieldLimits(field({ ref: "y" }), "x".repeat(500)).overChars).toBe(
      false
    );
  });
});

describe("drafts", () => {
  it("fills proposed values, normalizes checkboxes, and asks for blanks", () => {
    expect(initialDrafts(request)).toEqual({
      e1: { value: "We help teams remember.", action: "fill" },
      e2: { value: "true", action: "fill" },
      e3: { value: "  ", action: "ask" },
      e4: { value: "Winter 2027", action: "fill" },
    });
    expect(countToFill(request, initialDrafts(request))).toBe(3);
  });

  it("normalizes checkbox values", () => {
    expect(normalizeCheckboxValue("Checked")).toBe("true");
    expect(normalizeCheckboxValue("no")).toBe("false");
    expect(normalizeCheckboxValue("")).toBe("false");
  });

  it("keeps a proposed choice that isn't in the options", () => {
    const select = field({ ref: "s", kind: "select", options: ["A", "B"] });
    expect(choiceOptions(select, "C")).toEqual(["C", "A", "B"]);
    expect(choiceOptions(select, "A")).toEqual(["A", "B"]);
    expect(choiceOptions(select, "")).toEqual(["A", "B"]);
  });
});

describe("buildFillReviewResponse", () => {
  it("sends edited values and per-field actions on approve", () => {
    const drafts = {
      ...initialDrafts(request),
      e1: { value: "Edited answer", action: "fill" as const },
      e4: { value: "Spring 2027", action: "skip" as const },
    };
    expect(buildFillReviewResponse(request, drafts, "approve")).toEqual({
      reviewId: "review-1",
      decision: "approve",
      fields: [
        { ref: "e1", value: "Edited answer", action: "fill" },
        { ref: "e2", value: "true", action: "fill" },
        { ref: "e3", value: "  ", action: "ask" },
        { ref: "e4", value: "Spring 2027", action: "skip" },
      ],
    });
  });

  it("skips every field on decline", () => {
    const response = buildFillReviewResponse(
      request,
      initialDrafts(request),
      "decline"
    );
    expect(response.decision).toBe("decline");
    expect(response.fields.every((item) => item.action === "skip")).toBe(true);
  });

  it("falls back to the proposal for fields without a draft", () => {
    const response = buildFillReviewResponse(request, {}, "approve");
    expect(response.fields[0]).toEqual({
      ref: "e1",
      value: "We help teams remember.",
      action: "fill",
    });
  });
});
