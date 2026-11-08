import { describe, expect, it } from "bun:test";
import {
  parseSystemDictationHotkey,
  systemDictationClash,
} from "./system-dictation-key";

const entry = (enabled: boolean, type: string, parameters: number[]) =>
  JSON.stringify({ enabled, value: { type, parameters } });

describe("parseSystemDictationHotkey", () => {
  it("reads Press Control Key Twice", () => {
    expect(
      parseSystemDictationHotkey(
        entry(true, "modifier", [65535, 65535, 262144])
      )
    ).toBe("control");
  });

  it("reads either, left and right Command twice", () => {
    for (const mask of [1048576, 1048584, 1048592]) {
      expect(
        parseSystemDictationHotkey(
          entry(true, "modifier", [65535, 65535, mask])
        )
      ).toBe("command");
    }
  });

  it("treats a disabled shortcut as off", () => {
    expect(
      parseSystemDictationHotkey(entry(false, "standard", [65535, 65535, 0]))
    ).toBe("off");
  });

  it("ignores a combination like ⌃Z", () => {
    expect(
      parseSystemDictationHotkey(entry(true, "standard", [122, 6, 262144]))
    ).toBe("other");
  });

  it("is unknown when the entry can't be read", () => {
    expect(parseSystemDictationHotkey("")).toBe("unknown");
    expect(parseSystemDictationHotkey(JSON.stringify({ enabled: true }))).toBe(
      "unknown"
    );
  });
});

describe("systemDictationClash", () => {
  const control = { kind: "modifier", modifier: "control" } as const;
  const command = { kind: "modifier", modifier: "command" } as const;
  const combo = { kind: "combo", accelerator: "Control+Space" } as const;

  it("flags macOS Dictation on dictation's double-tap", () => {
    expect(systemDictationClash("control", control)).toBe("dictation");
    expect(systemDictationClash("command", command)).toBe("dictation");
  });

  it("flags macOS Dictation on ⌘ while Obvee has it", () => {
    expect(systemDictationClash("command", control)).toBe("agent");
    expect(systemDictationClash("command", combo)).toBe("agent");
  });

  it("follows Obvee's own shortcut", () => {
    expect(systemDictationClash("control", combo, control)).toBe("agent");
    expect(systemDictationClash("command", control, combo)).toBeNull();
  });

  it("is quiet otherwise", () => {
    expect(systemDictationClash("control", combo)).toBeNull();
    expect(systemDictationClash("other", control)).toBeNull();
    expect(systemDictationClash("off", control)).toBeNull();
    expect(systemDictationClash("unknown", control)).toBeNull();
  });
});
