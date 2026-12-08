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
      detail: "“On my way ↵ see you”",
    });
    expect(
      macActionCard({
        kind: "mac_action",
        title: "Run an AppleScript",
        preview: "**bold**\u0007",
      })
    ).toEqual({
      title: "Run an AppleScript",
      detail: "“**bold**”",
    });
    expect(
      macActionCard({ kind: "mac_action", title: "Press Return in Mail" })
    ).toEqual({
      title: "Press Return in Mail",
    });
    expect(
      macActionCard({
        kind: "mac_action",
        title: "T",
        preview: "x".repeat(400),
      })?.detail
    ).toHaveLength(302);
  });

  it("leaves other confirmations alone", () => {
    expect(macActionCard({ kind: "email", title: "Send it?" })).toBeNull();
    expect(macActionCard(null)).toBeNull();
    expect(macActionCard({ kind: "mac_action" })).toBeNull();
  });
});
