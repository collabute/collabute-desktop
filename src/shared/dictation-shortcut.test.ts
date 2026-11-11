import { describe, expect, it } from "bun:test";
import {
  DEFAULT_AGENT_SHORTCUT,
  DEFAULT_DICTATION_SHORTCUT,
  dictationFinishHint,
  dictationShortcutError,
  dictationShortcutLabel,
  dictationShortcutParts,
  shortcutKeyPlatform,
  RESERVED_SHORTCUT_ERROR,
  WINDOWS_KEY_ERROR,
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

  it("refuses Windows' own shortcuts there, and leaves the Mac's list alone", () => {
    const capture = (key: string, mods: Partial<ShortcutCaptureMods> = {}) => ({
      key,
      metaKey: false,
      ctrlKey: false,
      altKey: false,
      shiftKey: false,
      ...mods,
    });
    const reserved = [
      capture("s", { ctrlKey: true }),
      capture("w", { ctrlKey: true }),
      capture("c", { ctrlKey: true }),
      capture("v", { ctrlKey: true }),
      capture("F4", { altKey: true }),
      capture("t", { ctrlKey: true, shiftKey: true }),
      capture(" ", { altKey: true }),
      // Still refused from the shared list: Win+V is clipboard history.
      capture("v", { metaKey: true }),
    ];
    for (const input of reserved) {
      expect(shortcutFromCapture(input, "windows")).toEqual({
        error: RESERVED_SHORTCUT_ERROR,
      });
    }
    expect(
      dictationShortcutError(
        { kind: "combo", accelerator: "Control+S" },
        "windows"
      )
    ).toBe(RESERVED_SHORTCUT_ERROR);
    expect(
      dictationShortcutError(
        { kind: "combo", accelerator: "Alt+F4" },
        "windows"
      )
    ).toBe(RESERVED_SHORTCUT_ERROR);
    // Free combos still work on Windows.
    expect(
      shortcutFromCapture(
        capture("d", { ctrlKey: true, shiftKey: true }),
        "windows"
      )
    ).toEqual({
      shortcut: { kind: "combo", accelerator: "Control+Shift+D" },
    });
    // The Mac is unchanged: Control+S and Option+F4 were never its system keys.
    expect(shortcutFromCapture(capture("s", { ctrlKey: true }))).toEqual({
      shortcut: { kind: "combo", accelerator: "Control+S" },
    });
    expect(shortcutFromCapture(capture("F4", { altKey: true }))).toEqual({
      shortcut: { kind: "combo", accelerator: "Alt+F4" },
    });
    expect(shortcutFromCapture(capture("c", { ctrlKey: true }))).toEqual({
      error: RESERVED_SHORTCUT_ERROR,
    });
    expect(
      dictationShortcutError({ kind: "combo", accelerator: "Control+S" }, "mac")
    ).toBeNull();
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

type ShortcutCaptureMods = Pick<
  Parameters<typeof shortcutFromCapture>[0],
  "metaKey" | "ctrlKey" | "altKey" | "shiftKey"
>;
