import { describe, expect, it } from "bun:test";
import {
  DEFAULT_TRANSFORM_SETTINGS,
  DEFAULT_TRANSFORM_SHORTCUT,
  DICTATION_TRANSFORMS_LIMIT,
  parseDictationTransformMetrics,
  parseDictationTransforms,
  parseDictationTransformSettings,
  transformKind,
  transformPayload,
} from "./dictation-transforms";

describe("parseDictationTransforms", () => {
  it("keeps valid custom transforms, trimmed and capped", () => {
    const parsed = parseDictationTransforms([
      { id: "a", name: "  Formal   tone ", instruction: " Make it formal. " },
      { id: "b", name: "n".repeat(150), instruction: "i".repeat(600) },
      { id: "a", name: "Dup", instruction: "dup" },
      { id: "polish", name: "Fake", instruction: "x" },
      { id: "c", name: " ", instruction: "x" },
      { id: "d", name: "x", instruction: "" },
      { id: "", name: "x", instruction: "x" },
      "junk",
      null,
    ]);
    expect(parsed.map((item) => item.id)).toEqual(["a", "b"]);
    expect(parsed[0]).toEqual({ id: "a", name: "Formal tone", instruction: "Make it formal." });
    expect(parsed[1].name).toHaveLength(100);
    expect(parsed[1].instruction).toHaveLength(500);
  });

  it("keeps at most the limit", () => {
    const many = Array.from({ length: 30 }, (_, index) => ({
      id: `t${index}`,
      name: `T${index}`,
      instruction: "Do it",
    }));
    expect(parseDictationTransforms(many)).toHaveLength(DICTATION_TRANSFORMS_LIMIT);
  });

  it("caps by code points, not UTF-16 units", () => {
    const [parsed] = parseDictationTransforms([
      { id: "e", name: "😀".repeat(120), instruction: "x" },
    ]);
    expect(Array.from(parsed.name)).toHaveLength(100);
  });
});

describe("parseDictationTransformSettings", () => {
  it("falls back to Polish on ⌥⇧R with nothing after dictation", () => {
    expect(parseDictationTransformSettings(undefined)).toEqual(DEFAULT_TRANSFORM_SETTINGS);
    expect(DEFAULT_TRANSFORM_SETTINGS.shortcut).toEqual(DEFAULT_TRANSFORM_SHORTCUT);
    expect(DEFAULT_TRANSFORM_SHORTCUT).toEqual({ kind: "combo", accelerator: "Alt+Shift+R" });
    // Already canonical, so a stored default reads back unchanged.
    expect(
      parseDictationTransformSettings({ shortcut: DEFAULT_TRANSFORM_SHORTCUT }).shortcut
    ).toEqual(DEFAULT_TRANSFORM_SHORTCUT);
  });

  it("keeps ids that exist and drops ones that don't", () => {
    const custom = [{ id: "c1", name: "Formal", instruction: "Formal" }];
    expect(
      parseDictationTransformSettings({
        custom,
        shortcut: { kind: "combo", accelerator: "ctrl+alt+t" },
        shortcutTransformId: "c1",
        afterDictationId: "prompt",
      })
    ).toEqual({
      custom,
      shortcut: { kind: "combo", accelerator: "Control+Alt+T" },
      shortcutTransformId: "c1",
      afterDictationId: "prompt",
    });
    const stale = parseDictationTransformSettings({
      custom: [],
      shortcutTransformId: "gone",
      afterDictationId: "gone",
    });
    expect(stale.shortcutTransformId).toBe("polish");
    expect(stale.afterDictationId).toBeNull();
  });

  it("only takes a key combination for the shortcut", () => {
    expect(
      parseDictationTransformSettings({ shortcut: { kind: "modifier", modifier: "option" } })
        .shortcut
    ).toEqual(DEFAULT_TRANSFORM_SHORTCUT);
  });
});

describe("transformPayload", () => {
  const custom = [{ id: "c1", name: "Formal", instruction: "Make it formal" }];
  it("sends built-ins by id and custom ones by instruction", () => {
    expect(transformPayload("polish", custom)).toBe("polish");
    expect(transformPayload("c1", custom)).toEqual({ instruction: "Make it formal", name: "Formal" });
    expect(transformPayload("gone", custom)).toBeNull();
    expect(transformKind("c1")).toBe("custom");
    expect(transformKind("prompt")).toBe("prompt");
  });
});

describe("parseDictationTransformMetrics", () => {
  it("takes counts only", () => {
    expect(
      parseDictationTransformMetrics({
        trigger: "shortcut",
        transform: "polish",
        outcome: "failed",
        reason: "rate_limited",
        inputChars: 12.4,
        outputChars: 0,
        latencyMs: 900,
        text: "secret",
      })
    ).toEqual({
      trigger: "shortcut",
      transform: "polish",
      outcome: "failed",
      reason: "rate_limited",
      inputChars: 12,
      outputChars: 0,
      latencyMs: 900,
    });
    expect(parseDictationTransformMetrics({ trigger: "x" })).toBeNull();
  });
});
