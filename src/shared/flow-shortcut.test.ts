import { describe, expect, test } from "bun:test";
import {
  flowBlockedByDictation,
  flowShortcut,
  flowShortcutKeys,
  flowShortcutLabel,
  WINDOWS_FLOW_ACCELERATOR,
} from "./flow-shortcut";

describe("Flow's shortcut", () => {
  test("a ⌘ double-tap on the Mac", () => {
    expect(flowShortcut("mac")).toEqual({
      kind: "double-tap",
      modifier: "command",
    });
    expect(flowShortcutKeys("mac")).toEqual(["⌘", "⌘"]);
    expect(flowShortcutLabel("mac")).toBe("⌘");
  });

  test("Ctrl+Alt+Space on Windows, from the one constant, with no Mac glyphs", () => {
    expect(WINDOWS_FLOW_ACCELERATOR).toBe("Control+Alt+Space");
    expect(flowShortcut("windows")).toEqual({
      kind: "chord",
      accelerator: WINDOWS_FLOW_ACCELERATOR,
    });
    expect(flowShortcutKeys("windows")).toEqual(["Ctrl", "Alt", "Space"]);
    expect(flowShortcutLabel("windows")).toBe("Ctrl+Alt+Space");
    expect(flowShortcutLabel("windows")).not.toMatch(/[⌘⌥⌃⇧]/);
  });

  test("off when dictation took its gesture", () => {
    const command = { kind: "modifier", modifier: "command" } as const;
    const control = { kind: "modifier", modifier: "control" } as const;
    const chord = { kind: "combo", accelerator: "Control+Alt+Space" } as const;
    // Ctrl+Space is no longer Flow's: dictation may use it.
    const ctrlSpace = { kind: "combo", accelerator: "Control+Space" } as const;
    expect(flowBlockedByDictation(command, "mac")).toBe(true);
    expect(flowBlockedByDictation(control, "mac")).toBe(false);
    expect(flowBlockedByDictation(chord, "mac")).toBe(false);
    expect(flowBlockedByDictation(chord, "windows")).toBe(true);
    expect(flowBlockedByDictation(ctrlSpace, "windows")).toBe(false);
    expect(flowBlockedByDictation(command, "windows")).toBe(false);
    expect(flowBlockedByDictation(control, "windows")).toBe(false);
  });
});
