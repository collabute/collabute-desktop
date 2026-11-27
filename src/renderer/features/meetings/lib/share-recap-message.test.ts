import { describe, expect, test } from "bun:test";
import {
  stripLeadingTitle,
  buildDefaultRecapDraft,
  buildGmailComposeUrl,
  normalizeEmailList,
  toPlainTextMessage,
  toSlackMessage,
} from "./share-recap-message";

describe("share recap message", () => {
  test("prefers the server-made recap for the first draft", () => {
    expect(
      buildDefaultRecapDraft({
        title: "Sync",
        brief: "Brief",
        prefilledMessage: "  *Sync*\nReady  ",
      })
    ).toBe("**Sync**\nReady");
    expect(buildDefaultRecapDraft({ title: "Sync", brief: "We met." })).toBe(
      "**Sync**\n\nWe met."
    );
    expect(buildDefaultRecapDraft({ title: "Sync", brief: null })).toBe(
      "**Sync**"
    );
  });

  test("turns light markdown into Slack mrkdwn with an optional link", () => {
    expect(toSlackMessage("## Decisions\n- Ship **Friday**")).toBe(
      "*Decisions*\n- Ship *Friday*"
    );
    expect(toSlackMessage("Hi", "https://x.test/m/1")).toBe(
      "Hi\n\n<https://x.test/m/1|Open the full meeting notes>"
    );
  });

  test("strips formatting for email", () => {
    expect(
      toPlainTextMessage(
        "*Sync*\n## Next\n> Quote\n* Ship **Friday**",
        "https://x.test"
      )
    ).toBe(
      "Sync\nNext\nQuote\n- Ship Friday\n\nFull meeting notes: https://x.test"
    );
  });

  test("normalizes recipient lists", () => {
    expect(
      normalizeEmailList([" A@x.com", "a@x.com", "bad", "b@y.io"])
    ).toEqual(["a@x.com", "b@y.io"]);
  });

  test("addresses one Gmail draft to everyone", () => {
    const url = buildGmailComposeUrl({
      to: ["a@x.com", "b@y.io"],
      subject: "Recap: Sync",
      body: "Hi & bye",
    });
    expect(url).toContain("to=a%40x.com%2Cb%40y.io");
    expect(url).toContain("su=Recap%3A%20Sync");
    expect(url).toContain("body=Hi%20%26%20bye");
  });

  test("drops a leading title line for the email template", () => {
    expect(stripLeadingTitle("**Sync**\n\nWe met.", "Sync")).toBe("We met.");
    expect(stripLeadingTitle("*Sync*\nWe met.", "sync")).toBe("We met.");
    expect(stripLeadingTitle("## Sync\nWe met.", "Sync")).toBe("We met.");
    expect(stripLeadingTitle("**Other**\nWe met.", "Sync")).toBe(
      "**Other**\nWe met."
    );
  });
});
