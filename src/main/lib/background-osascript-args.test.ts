import { describe, expect, it } from "bun:test";
import { backgroundOsascriptArgs } from "./background-osascript-args";

describe("backgroundOsascriptArgs", () => {
  it("hides osascript from the Dock before the caller's script runs", () => {
    const args = backgroundOsascriptArgs('tell application "System Events" to return 1');

    expect(args.filter((arg) => arg === "-e")).toHaveLength(4);
    expect(args[1]).toBe('use framework "AppKit"');
    expect(args[5]).toContain("NSApplicationActivationPolicyProhibited");
    expect(args.at(-1)).toBe('tell application "System Events" to return 1');
  });
});
