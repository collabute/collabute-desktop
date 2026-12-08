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
      preview: "On my way↵\nsee you",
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
      preview: "**bold**",
    });
    expect(
      macActionCard({ kind: "mac_action", title: "Press Return in Mail" })
    ).toEqual({
      title: "Press Return in Mail",
      detail: undefined,
    });
    // A whole script shows (the notch scrolls it), tabs marked.
    const script = `a\tb\n${"x".repeat(3_990)}`;
    expect(
      macActionCard({ kind: "mac_action", title: "T", preview: script })
        ?.preview
    ).toBe(`a⇥b↵\n${"x".repeat(3_990)}`);
    expect(
      macActionCard({
        kind: "mac_action",
        title: "T",
        preview: "x".repeat(9_000),
      })?.preview
    ).toHaveLength(4_200);
  });

  it("leaves other confirmations alone", () => {
    expect(macActionCard({ kind: "email", title: "Send it?" })).toBeNull();
    expect(macActionCard(null)).toBeNull();
    expect(macActionCard({ kind: "mac_action" })).toBeNull();
  });
});
