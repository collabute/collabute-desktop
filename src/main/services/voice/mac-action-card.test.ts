import { describe, expect, it } from "bun:test";
import { macActionCard } from "./mac-action-card";

describe("macActionCard", () => {
  it("shows the held Mac action's title and quotes its preview as plain text", () => {
    expect(
      macActionCard({
        kind: "mac_action",
        title: "Paste and send in Slack",
        preview: "On my way\nsee you",
      })
    ).toEqual({
      title: "Paste and send in Slack",
      detail: undefined,
      // The executor marks line breaks that press Return; the card doesn't re-mark.
      preview: "On my way\nsee you",
    });
    expect(
      macActionCard({
        kind: "mac_action",
        title: "Run an AppleScript",
        preview: "**bold**\u0007",
      })
    ).toEqual({
      title: "Run an AppleScript",
      detail: undefined,
      preview: "**bold**\\u0007",
    });
    // Direction and format controls can't hide or reorder what runs.
    expect(
      macActionCard({
        kind: "mac_action",
        title: "Run\u202E an AppleScript",
        preview: "echo hi\u202Eevil\u200B\n\n\n\n\nend",
      })
    ).toEqual({
      title: "Run\\u202E an AppleScript",
      detail: undefined,
      preview: "echo hi\\u202Eevil\\u200B\n(4 blank lines)\nend",
    });
    expect(
      macActionCard({ kind: "mac_action", title: "Press Return in Mail" })
    ).toEqual({
      title: "Press Return in Mail",
      detail: undefined,
    });
    // A whole script shows (the notch scrolls it), tabs as \t.
    const script = `a\tb\n${"x".repeat(3_990)}`;
    expect(
      macActionCard({ kind: "mac_action", title: "T", preview: script })
        ?.preview
    ).toBe(`a\\tb\n${"x".repeat(3_990)}`);
    expect(
      macActionCard({
        kind: "mac_action",
        title: "T",
        preview: "x".repeat(9_000),
      })?.preview
    ).toBe(`${"x".repeat(6_000)}… (+3000 more characters)`);
  });

  it("leaves other confirmations alone", () => {
    expect(macActionCard({ kind: "email", title: "Send it?" })).toBeNull();
    expect(macActionCard(null)).toBeNull();
    expect(macActionCard({ kind: "mac_action" })).toBeNull();
  });
});
