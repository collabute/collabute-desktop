import { describe, expect, it } from "bun:test";
import { resolveAppShortcut } from "./shortcuts";
const event = (overrides: Partial<KeyboardEvent> = {}) => ({
  key: "k",
  metaKey: true,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  repeat: false,
  isComposing: false,
  defaultPrevented: false,
  ...overrides,
});
describe("workspace keyboard shortcuts", () => {
  it("uses the platform modifier and accepts uppercase key values", () => {
    expect(resolveAppShortcut(event({ key: "K" }), true)).toBe("search");
    expect(
      resolveAppShortcut(event({ metaKey: false, ctrlKey: true }), false)
    ).toBe("search");
    expect(resolveAppShortcut(event(), false)).toBeNull();
    expect(resolveAppShortcut(event({ ctrlKey: true }), true)).toBeNull();
  });
  it("requires the exact chord so typing and modified commands are untouched", () => {
    expect(resolveAppShortcut(event({ metaKey: false }), true)).toBeNull();
    expect(resolveAppShortcut(event({ altKey: true }), true)).toBeNull();
    expect(resolveAppShortcut(event({ shiftKey: true }), true)).toBeNull();
    expect(resolveAppShortcut(event({ key: "o", shiftKey: true }), true)).toBe(
      "new-chat"
    );
    expect(resolveAppShortcut(event({ key: "o" }), true)).toBeNull();
  });
  it("ignores IME composition, held keys, and already-handled commands", () => {
    expect(resolveAppShortcut(event({ isComposing: true }), true)).toBeNull();
    expect(resolveAppShortcut(event({ repeat: true }), true)).toBeNull();
    expect(
      resolveAppShortcut(event({ defaultPrevented: true }), true)
    ).toBeNull();
  });
  it("resolves settings, back, composer focus and discoverable help", () => {
    for (const [key, command] of [
      [",", "settings"],
      ["[", "back"],
      ["l", "focus-composer"],
      ["/", "help"],
    ]) {
      expect(resolveAppShortcut(event({ key }), true)).toBe(command);
    }
  });
});
