import { describe, expect, it } from "bun:test";
import {
  buildHeardAboutAnswer,
  heardAboutEventProperties,
} from "./heard-about";

describe("buildHeardAboutAnswer", () => {
  it("is null when nothing was picked", () => {
    expect(buildHeardAboutAnswer("", "")).toBeNull();
    expect(buildHeardAboutAnswer("", "typed then deselected")).toBeNull();
  });

  it("is null for values that are not options", () => {
    expect(buildHeardAboutAnswer("TikTok", "")).toBeNull();
  });

  it("keeps the picked source and ignores stray other text", () => {
    expect(buildHeardAboutAnswer("ChatGPT", "leftover")).toEqual({
      source: "ChatGPT",
    });
  });

  it("adds trimmed free text for Other", () => {
    expect(buildHeardAboutAnswer("Other", "  a podcast  ")).toEqual({
      source: "Other",
      source_other: "a podcast",
    });
  });

  it("sends Other without text when the box is blank", () => {
    expect(buildHeardAboutAnswer("Other", "   ")).toEqual({ source: "Other" });
  });

  it("caps the free text at 100 characters", () => {
    const answer = buildHeardAboutAnswer("Other", "x".repeat(150));
    expect(answer?.source_other).toHaveLength(100);
  });
});

describe("heardAboutEventProperties", () => {
  it("sets heard_about on the person", () => {
    expect(
      heardAboutEventProperties({ source: "Other", source_other: "a podcast" })
    ).toEqual({
      source: "Other",
      source_other: "a podcast",
      $set: { heard_about: "Other" },
    });
  });
});
