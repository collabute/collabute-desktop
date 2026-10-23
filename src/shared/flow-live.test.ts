import { describe, expect, it } from "bun:test";
import { FLOW_LIVE_TOOLS, flowLiveInstructions, spokenTail } from "./flow-live";

describe("flowLiveInstructions", () => {
  it("names the fallback language and the time", () => {
    const text = flowLiveInstructions({ appLanguage: "Persian (Farsi)", now: "Friday 3pm" });
    expect(text).toContain("use Persian (Farsi)");
    expect(text).toContain("It is Friday 3pm.");
    expect(text).not.toContain("\n\n\n");
  });
});

describe("FLOW_LIVE_TOOLS", () => {
  it("offers ask_flow, answer_flow and end_conversation", () => {
    expect(FLOW_LIVE_TOOLS.map((tool) => tool.name)).toEqual([
      "ask_flow",
      "answer_flow",
      "end_conversation",
    ]);
  });
});

describe("spokenTail", () => {
  it("keeps short text whole", () => {
    expect(spokenTail("You have three meetings.")).toBe("You have three meetings.");
  });

  it("keeps the end of long text from a word boundary", () => {
    const tail = spokenTail("one two three four five six seven", 15);
    expect(tail.startsWith("…")).toBe(true);
    expect(tail.endsWith("seven")).toBe(true);
    expect(tail).not.toMatch(/…\S*ou /);
  });
});
