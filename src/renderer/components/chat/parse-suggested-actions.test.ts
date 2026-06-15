import { describe, expect, it } from "bun:test";
import { parseSuggestedActions } from "./parse-suggested-actions";

// The exact shape from the Teams screenshot: prose, an offer lead-in, then an
// ordered list of three short actions.
const TEAMS_EXAMPLE = `Your Teams integration looks connected, but it's very quiet right now.

So the clear signal is: the integration is working enough to read the channel.

If you want, I can next:

1. check whether the Teams app is installed / what the channel setup looks like,
2. search Teams for a specific topic or person,
3. summarize the recent conversation thread if you want more detail.`;

describe("parseSuggestedActions", () => {
  it("detects a trailing offer list and returns ordered actions", () => {
    const result = parseSuggestedActions(TEAMS_EXAMPLE);
    expect(result).not.toBeNull();
    expect(result!.actions).toEqual([
      "check whether the Teams app is installed / what the channel setup looks like,",
      "search Teams for a specific topic or person,",
      "summarize the recent conversation thread if you want more detail.",
    ]);
    expect(result!.leadIn).toBe("If you want, I can next:");
    // preText keeps the prose before the lead-in, and excludes the lead-in.
    expect(result!.preText).toContain("very quiet right now");
    expect(result!.preText).not.toContain("If you want, I can next:");
  });

  it("does NOT fire on a factual trailing list with no offer lead-in", () => {
    const md = `Here is what I found:

1. The build passed.
2. Two tests were skipped.
3. Coverage held at 82%.`;
    expect(parseSuggestedActions(md)).toBeNull();
  });

  it("does NOT fire when the list is not the last block", () => {
    const md = `If you want, I can next:

1. do the first thing,
2. do the second thing.

Let me know which one.`;
    expect(parseSuggestedActions(md)).toBeNull();
  });

  it("does NOT fire on a plain bulleted info list", () => {
    const md = `What I found in the channel:

- Team: Collabute
- Channel: General
- Recent activity: 3 messages`;
    expect(parseSuggestedActions(md)).toBeNull();
  });

  it("does NOT fire when there is only one item", () => {
    const md = `Would you like me to:

1. summarize the thread?`;
    expect(parseSuggestedActions(md)).toBeNull();
  });

  it("does NOT fire when an item contains a link or code", () => {
    const md = `I can next:

1. open [the dashboard](https://example.com),
2. restart the service.`;
    expect(parseSuggestedActions(md)).toBeNull();
  });

  it("does NOT fire on empty or whitespace input", () => {
    expect(parseSuggestedActions("")).toBeNull();
    expect(parseSuggestedActions("   \n  ")).toBeNull();
  });

  it("fires on an explicit suggested-actions HTML marker before the list", () => {
    const md = `Some summary text.

<!-- suggested-actions -->

1. run the migration,
2. roll back instead.`;
    const result = parseSuggestedActions(md);
    expect(result).not.toBeNull();
    expect(result!.leadIn).toBe("");
    expect(result!.actions).toEqual([
      "run the migration,",
      "roll back instead.",
    ]);
  });

  it("does NOT fire when an item contains a bare URL", () => {
    const md = `I can next:

1. visit https://example.com/dashboard now,
2. restart the service.`;
    expect(parseSuggestedActions(md)).toBeNull();
  });

  it("fires on an unordered (bulleted) offer list (intentional)", () => {
    const md = `Want me to:

- restart the service,
- clear the cache?`;
    const result = parseSuggestedActions(md);
    expect(result).not.toBeNull();
    expect(result!.actions).toEqual([
      "restart the service,",
      "clear the cache?",
    ]);
  });

  it("fires on a loose list (blank lines between items)", () => {
    const md = `If you want, I can:

1. do the first thing,

2. do the second thing.`;
    const result = parseSuggestedActions(md);
    expect(result).not.toBeNull();
    expect(result!.actions).toEqual([
      "do the first thing,",
      "do the second thing.",
    ]);
  });

  it("does NOT fire when an item has a nested sublist", () => {
    const md = `I can next:

1. do the first thing
   - with a sub-detail
2. do the second thing.`;
    expect(parseSuggestedActions(md)).toBeNull();
  });

  it("keeps body prose in preText when the offer paragraph also carries it", () => {
    const md = `I checked everything for you. If you want, I can next:

1. do the first thing,
2. do the second thing.`;
    const result = parseSuggestedActions(md);
    expect(result).not.toBeNull();
    // The mixed prose+offer paragraph stays in the rendered body, not the label.
    expect(result!.leadIn).toBe("");
    expect(result!.preText).toContain("I checked everything for you.");
    expect(result!.preText).toContain("If you want, I can next:");
    expect(result!.actions).toEqual([
      "do the first thing,",
      "do the second thing.",
    ]);
  });

  it("collapses soft-wrapped item text to a single line", () => {
    const md = `If you want, I can:

1. do the first thing
   that wraps to a second line,
2. restart the service.`;
    const result = parseSuggestedActions(md);
    expect(result).not.toBeNull();
    expect(result!.actions).toEqual([
      "do the first thing that wraps to a second line,",
      "restart the service.",
    ]);
  });
});
