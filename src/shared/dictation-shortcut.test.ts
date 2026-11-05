import { describe, expect, it } from "bun:test";
import {
  DEFAULT_DICTATION_SHORTCUT,
  dictationFinishHint,
  dictationShortcutError,
  dictationShortcutLabel,
  dictationShortcutParts,
  shortcutKeyPlatform,
  WINDOWS_KEY_ERROR,
  migrateDictationShortcutForAgent,
  normalizeDictationShortcut,
  shortcutFromCapture,
} from "./dictation-shortcut";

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

  it("moves a stored ⌘ shortcut to the default once, for the voice agent", () => {
    expect(
      migrateDictationShortcutForAgent(
        { kind: "modifier", modifier: "command" },
        false
      )
    ).toEqual({ shortcut: DEFAULT_DICTATION_SHORTCUT, changed: true });
    // After the one-time move, a ⌘ choice is the user's and stays.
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

describe("dictation shortcut on Windows", () => {
  it("names keys as Windows does, never with a Mac glyph", () => {
    expect(
      dictationShortcutParts(DEFAULT_DICTATION_SHORTCUT, "windows")
    ).toEqual(["Ctrl"]);
    expect(
      dictationShortcutParts(
        { kind: "modifier", modifier: "option" },
        "windows"
      )
    ).toEqual(["Alt"]);
    expect(
      dictationShortcutParts(
        { kind: "combo", accelerator: "Command+Control+Alt+Shift+K" },
        "windows"
      )
    ).toEqual(["Win", "Ctrl", "Alt", "Shift", "K"]);
    expect(
      dictationShortcutLabel(
        { kind: "combo", accelerator: "Control+Shift+D" },
        "windows"
      )
    ).toBe("Ctrl+Shift+D");
    expect(
      dictationShortcutLabel(
        { kind: "combo", accelerator: "Control+Shift+D" },
        "windows"
      )
    ).not.toMatch(/[⌘⌥⌃⇧]/);
  });

  it("keeps the Mac's glyphs and spacing unchanged", () => {
    expect(dictationShortcutParts(DEFAULT_DICTATION_SHORTCUT)).toEqual(["⌃"]);
    expect(dictationShortcutLabel(DEFAULT_DICTATION_SHORTCUT, "mac")).toBe("⌃");
    expect(
      dictationShortcutLabel({ kind: "combo", accelerator: "Command+K" }, "mac")
    ).toBe("⌘ K");
  });

  it("refuses the Windows key as a double-tap there, only there", () => {
    const win = { kind: "modifier", modifier: "command" } as const;
    expect(dictationShortcutError(win, "windows")).toBe(WINDOWS_KEY_ERROR);
    expect(dictationShortcutError(win, "mac")).toBeNull();
    expect(
      dictationShortcutError(DEFAULT_DICTATION_SHORTCUT, "windows")
    ).toBeNull();
    const capture = {
      key: "Meta",
      metaKey: true,
      ctrlKey: false,
      altKey: false,
      shiftKey: false,
    };
    expect(shortcutFromCapture(capture, "windows")).toEqual({
      error: WINDOWS_KEY_ERROR,
    });
    expect(shortcutFromCapture(capture)).toEqual({
      shortcut: { kind: "modifier", modifier: "command" },
    });
  });

  it("asks for Windows modifiers with a bare key", () => {
    const result = shortcutFromCapture(
      {
        key: "d",
        metaKey: false,
        ctrlKey: false,
        altKey: false,
        shiftKey: false,
      },
      "windows"
    );
    expect("error" in result && result.error).toMatch(
      /^Hold Ctrl, Alt or Shift/
    );
  });

  it("picks key names from the Node platform", () => {
    expect(shortcutKeyPlatform("win32")).toBe("windows");
    expect(shortcutKeyPlatform("darwin")).toBe("mac");
  });
});
