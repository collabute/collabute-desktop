import { describe, expect, it } from "bun:test";
import {
  DEFAULT_AGENT_SHORTCUT,
  DEFAULT_DICTATION_SHORTCUT,
  dictationFinishHint,
  dictationShortcutParts,
  migrateDictationShortcutForAgent,
  normalizeAgentShortcut,
  normalizeDictationShortcut,
  parseDictationShortcutUpdate,
  shortcutFromCapture,
} from "./dictation-shortcut";

describe("Obvee shortcut", () => {
  it("defaults to a ⌘ double-tap", () => {
    expect(normalizeAgentShortcut(undefined)).toEqual(DEFAULT_AGENT_SHORTCUT);
    expect(DEFAULT_AGENT_SHORTCUT).toEqual({
      kind: "modifier",
      modifier: "command",
    });
  });

  it("keeps a stored choice", () => {
    expect(
      normalizeAgentShortcut({ kind: "combo", accelerator: "alt+space" })
    ).toEqual({ kind: "combo", accelerator: "Alt+Space" });
    expect(
      normalizeAgentShortcut({ kind: "modifier", modifier: "option" })
    ).toEqual({ kind: "modifier", modifier: "option" });
  });
});

describe("shortcut updates", () => {
  it("rejects a bad value instead of swapping in a default", () => {
    expect(
      parseDictationShortcutUpdate({ kind: "modifier", modifier: "fn" })
    ).toBeNull();
    expect(
      parseDictationShortcutUpdate({ kind: "combo", accelerator: "Command+Q" })
    ).toBeNull();
    expect(parseDictationShortcutUpdate(null)).toBeNull();
  });

  it("accepts a valid one", () => {
    expect(
      parseDictationShortcutUpdate({ kind: "modifier", modifier: "shift" })
    ).toEqual({ kind: "modifier", modifier: "shift" });
  });
});

describe("dictation shortcut", () => {
  it("keeps a double-tap modifier", () => {
    expect(
      shortcutFromCapture({
        key: "Meta",
        metaKey: true,
        ctrlKey: false,
        altKey: false,
        shiftKey: false,
      })
    ).toEqual({ shortcut: { kind: "modifier", modifier: "command" } });
  });

  it("accepts a combination", () => {
    expect(
      shortcutFromCapture({
        key: " ",
        metaKey: false,
        ctrlKey: true,
        altKey: false,
        shiftKey: false,
      })
    ).toEqual({ shortcut: { kind: "combo", accelerator: "Control+Space" } });
  });

  it("rejects a system shortcut", () => {
    expect(
      shortcutFromCapture({
        key: "c",
        metaKey: true,
        ctrlKey: false,
        altKey: false,
        shiftKey: false,
      })
    ).toEqual({
      error: "That shortcut belongs to the system. Try another combination.",
    });
  });

  it("rejects a bare letter", () => {
    const result = shortcutFromCapture({
      key: "d",
      metaKey: false,
      ctrlKey: false,
      altKey: false,
      shiftKey: false,
    });
    expect("error" in result).toBe(true);
  });

  it("describes how to finish", () => {
    expect(dictationShortcutParts(DEFAULT_DICTATION_SHORTCUT)).toEqual(["⌃"]);
    expect(dictationFinishHint(DEFAULT_DICTATION_SHORTCUT)).toBe(
      "Tap ⌃ once to finish"
    );
    expect(dictationFinishHint({ kind: "modifier", modifier: "command" })).toBe(
      "Tap ⌘ once to finish"
    );
    expect(
      dictationFinishHint({ kind: "combo", accelerator: "Control+Space" })
    ).toBe("Press ⌃ Space to finish");
  });

  it("drops an unknown saved shortcut", () => {
    expect(
      normalizeDictationShortcut({ kind: "combo", accelerator: "Command+Q" })
    ).toEqual(DEFAULT_DICTATION_SHORTCUT);
    expect(
      normalizeDictationShortcut({ kind: "modifier", modifier: "control" })
    ).toEqual({ kind: "modifier", modifier: "control" });
  });

  it("moves a stored fn shortcut to the default", () => {
    expect(
      normalizeDictationShortcut({ kind: "modifier", modifier: "fn" })
    ).toEqual(DEFAULT_DICTATION_SHORTCUT);
  });

  it("keeps a stored ⌘ shortcut, even without the migration marker", () => {
    // Prefs saved without the marker (fresh installs) used to lose ⌘ to the
    // default on the next restart, usually an update.
    expect(
      migrateDictationShortcutForAgent(
        { kind: "modifier", modifier: "command" },
        false
      )
    ).toEqual({
      shortcut: { kind: "modifier", modifier: "command" },
      changed: true,
    });
    expect(
      migrateDictationShortcutForAgent(
        { kind: "modifier", modifier: "command" },
        true
      )
    ).toEqual({
      shortcut: { kind: "modifier", modifier: "command" },
      changed: false,
    });
    expect(
      migrateDictationShortcutForAgent(
        { kind: "combo", accelerator: "Control+Space" },
        false
      )
    ).toEqual({
      shortcut: { kind: "combo", accelerator: "Control+Space" },
      changed: true,
    });
  });
});
