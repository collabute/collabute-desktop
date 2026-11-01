import { describe, expect, it } from "bun:test";
import {
  createTranscriptAccumulator,
  type TranscriptPart,
} from "./transcript-accumulator";

const ID = "item_1";

function run(parts: TranscriptPart[]): string[] {
  const accumulator = createTranscriptAccumulator();
  return parts.map((part) => accumulator.push(part));
}

describe("transcript accumulator", () => {
  // Recorded from microsoft/mai-transcribe-2-streaming via the AI Gateway.
  it("shows locked-in words plus the changing tail without repeating", () => {
    const shown = run([
      {
        type: "transcript-partial",
        id: ID,
        text: "Hey, can you check my calendar for",
      },
      { type: "transcript-delta", id: ID, delta: "Hey," },
      {
        type: "transcript-partial",
        id: ID,
        text: " can you check my calendar for tomorrow? Then",
      },
      { type: "transcript-delta", id: ID, delta: " can you check" },
      {
        type: "transcript-partial",
        id: ID,
        text: " my calendar for tomorrow? Then create a",
      },
      { type: "transcript-delta", id: ID, delta: " my calendar for tomorrow?" },
      { type: "transcript-delta", id: ID, delta: " Then create a ticket." },
    ]);

    expect(shown).toEqual([
      "Hey, can you check my calendar for",
      "Hey, can you check my calendar for",
      "Hey, can you check my calendar for tomorrow? Then",
      "Hey, can you check my calendar for tomorrow? Then",
      "Hey, can you check my calendar for tomorrow? Then create a",
      "Hey, can you check my calendar for tomorrow? Then create a",
      "Hey, can you check my calendar for tomorrow? Then create a ticket.",
    ]);
  });

  it("keeps the rest of the tail when a delta locks in only its start", () => {
    const shown = run([
      {
        type: "transcript-partial",
        id: ID,
        text: "tell Ali the meeting moved",
      },
      { type: "transcript-delta", id: ID, delta: " tell" },
    ]);
    expect(shown[1]).toBe("tell Ali the meeting moved");
  });

  it("lets the final text replace the segment", () => {
    const shown = run([
      { type: "transcript-delta", id: ID, delta: "K." },
      { type: "transcript-partial", id: ID, text: " Can you check" },
      {
        type: "transcript-final",
        id: ID,
        text: "K. Can you check my calendar?",
      },
    ]);
    expect(shown[2]).toBe("K. Can you check my calendar?");
  });

  it("joins separate segments in the order they started", () => {
    const shown = run([
      { type: "transcript-final", id: "a", text: "First thought." },
      { type: "transcript-partial", id: "b", text: "Second" },
      { type: "transcript-final", id: "b", text: "Second thought." },
    ]);
    expect(shown).toEqual([
      "First thought.",
      "First thought. Second",
      "First thought. Second thought.",
    ]);
  });

  it("treats parts without an id as one segment", () => {
    const shown = run([
      { type: "transcript-delta", delta: "hello" },
      { type: "transcript-delta", delta: " world" },
    ]);
    expect(shown[1]).toBe("hello world");
  });
  it("keeps the changing partial out of the settled text", () => {
    const accumulator = createTranscriptAccumulator();
    accumulator.push({
      type: "transcript-final",
      id: "a",
      text: "First thought.",
    });
    accumulator.push({ type: "transcript-delta", id: "b", delta: "Second" });
    accumulator.push({ type: "transcript-partial", id: "b", text: " thou" });
    expect(accumulator.text()).toBe("First thought. Second thou");
    expect(accumulator.settledText()).toBe("First thought. Second");
    accumulator.push({
      type: "transcript-final",
      id: "b",
      text: "Second thought.",
    });
    expect(accumulator.settledText()).toBe("First thought. Second thought.");
  });
});
