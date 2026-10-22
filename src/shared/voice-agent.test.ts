import { describe, expect, it } from "bun:test";
import { classifyConfirmation, parseSseEvents } from "./voice-agent";

describe("parseSseEvents", () => {
  it("returns complete events and keeps the unfinished tail", () => {
    const { events, rest } = parseSseEvents<{ type: string }>(
      'data: {"type":"status"}\n\n: keepalive\n\ndata: {"type":"rep'
    );
    expect(events).toEqual([{ type: "status" }]);
    expect(rest).toBe('data: {"type":"rep');
  });

  it("skips malformed events", () => {
    const { events } = parseSseEvents('data: nope\n\ndata: {"a":1}\n\n');
    expect(events).toEqual([{ a: 1 }]);
  });
});

describe("classifyConfirmation", () => {
  it("accepts short clear answers", () => {
    expect(classifyConfirmation("Yes.")).toBe("yes");
    expect(classifyConfirmation("yeah, send it")).toBe("yes");
    expect(classifyConfirmation("Send it!")).toBe("yes");
    expect(classifyConfirmation("no thanks")).toBe("no");
    expect(classifyConfirmation("Cancel")).toBe("no");
  });

  it("never treats a longer sentence as approval", () => {
    expect(
      classifyConfirmation("yes and also tell Sara about the deck")
    ).toBeNull();
    expect(classifyConfirmation("what's the weather")).toBeNull();
    expect(classifyConfirmation("")).toBeNull();
  });
});
