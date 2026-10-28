import { describe, expect, it } from "bun:test";
import { captionTail, parseNotchOutput, toFlowVoiceState } from "./notch";

describe("captionTail", () => {
  it("keeps short text as is", () => {
    expect(captionTail("  hello   there ")).toBe("hello there");
  });

  it("keeps only the last words of long text", () => {
    expect(captionTail("one two three four five six", 3)).toBe(
      "…four five six"
    );
  });

  it("returns an empty caption for silence", () => {
    expect(captionTail("   ")).toBe("");
  });
});

describe("parseNotchOutput", () => {
  it("reads ready and button clicks", () => {
    expect(parseNotchOutput('{"type":"ready","hasNotch":true}')).toEqual({
      type: "ready",
    });
    expect(parseNotchOutput('{"type":"action","id":"connect"}')).toEqual({
      type: "action",
      id: "connect",
    });
  });

  it("reads the audio output", () => {
    expect(
      parseNotchOutput('{"type":"audioRoute","headphones":true,"name":"AirPods Pro"}')
    ).toEqual({ type: "audioRoute", headphones: true, name: "AirPods Pro" });
  });

  it("ignores anything else", () => {
    expect(parseNotchOutput("2026-10-23 log line")).toBeNull();
    expect(parseNotchOutput('{"type":"action","id":""}')).toBeNull();
    expect(parseNotchOutput('{"type":"action","id":3}')).toBeNull();
  });
});

describe("toFlowVoiceState", () => {
  it("maps notch states to what the window shows", () => {
    expect(toFlowVoiceState({ kind: "idle" })).toEqual({ kind: "idle" });
    expect(
      toFlowVoiceState({ kind: "finishing", caption: " hello " })
    ).toEqual({ kind: "dictating", text: "hello" });
    expect(toFlowVoiceState({ kind: "agentListening" })).toEqual({
      kind: "listening",
    });
    expect(
      toFlowVoiceState({ kind: "working", status: "Checking your calendar" })
    ).toEqual({ kind: "working", text: "Checking your calendar" });
    expect(
      toFlowVoiceState({ kind: "notice", title: "Done", tone: "success" })
    ).toEqual({ kind: "notice", text: "Done" });
  });
});
