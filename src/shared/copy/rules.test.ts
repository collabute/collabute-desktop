import { describe, expect, it } from "bun:test";
import { TRANSLATION_TABLES } from "@renderer/lib/i18n/locales";
import { MAIN_TRANSLATION_TABLES } from "@main/i18n/locales";
import { copyProblems } from "./rules";

describe("copyProblems", () => {
  it("flags exclamation marks, emoji and hype", () => {
    expect(copyProblems("Saved!")).toEqual(["exclamation mark"]);
    expect(copyProblems("Done 🎉")).toEqual(["emoji"]);
    expect(copyProblems("Seamlessly sync your meetings")).toEqual([
      'hype word "seamlessly"',
    ]);
  });

  it("passes plain copy and Mac key symbols", () => {
    expect(copyProblems("Double-tap ⌘, say it.")).toEqual([]);
    expect(copyProblems("You unlocked a free month of Pro")).toEqual([]);
    expect(copyProblems("© 2026 Collabute · Open ↗ · ▶ Play")).toEqual([]);
  });
});

describe("every user-facing English string", () => {
  const sources = [...TRANSLATION_TABLES, ...MAIN_TRANSLATION_TABLES].flatMap(
    (table) => Object.keys(table)
  );

  it("follows the copy rules", () => {
    const failures = sources
      .map((source) => ({ source, problems: copyProblems(source) }))
      .filter(({ problems }) => problems.length > 0);
    expect(failures).toEqual([]);
  });
});
