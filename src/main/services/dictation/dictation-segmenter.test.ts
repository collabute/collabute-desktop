import { describe, expect, it } from "bun:test";
import { DictationSegmenter, MAX_SEGMENT_CHARS } from "./dictation-segmenter";

describe("DictationSegmenter", () => {
  it("cuts a segment at each sentence end", () => {
    const segmenter = new DictationSegmenter();
    expect(segmenter.update("Hello there. How are")).toEqual([
      { id: "s1", revision: 0, text: "Hello there." },
    ]);
    expect(segmenter.tail()).toBe("How are");
    expect(segmenter.update("Hello there. How are you? Fine")).toEqual([
      { id: "s2", revision: 0, text: "How are you?" },
    ]);
    expect(segmenter.segments().map((s) => s.text)).toEqual([
      "Hello there.",
      "How are you?",
    ]);
  });

  it("handles Persian and Arabic question marks", () => {
    const segmenter = new DictationSegmenter();
    expect(segmenter.update("فردا میای؟ باشه").map((s) => s.text)).toEqual([
      "فردا میای؟",
    ]);
  });

  it("keeps unfinished words in the tail until a pause", () => {
    const segmenter = new DictationSegmenter();
    expect(segmenter.update("so we should probably")).toEqual([]);
    expect(segmenter.update("so we should probably", { pause: true })).toEqual([
      { id: "s1", revision: 0, text: "so we should probably" },
    ]);
    expect(segmenter.tail()).toBe("");
    expect(segmenter.update("so we should probably ship it")).toEqual([]);
    expect(segmenter.tail()).toBe("ship it");
  });

  it("does nothing on a pause with no new words", () => {
    const segmenter = new DictationSegmenter();
    segmenter.update("Done.");
    expect(segmenter.update("Done.", { pause: true })).toEqual([]);
  });

  it("bumps a revision when settled words change under a segment", () => {
    const segmenter = new DictationSegmenter();
    segmenter.update("I'll call Jon. Then");
    expect(segmenter.update("I'll call John. Then")).toEqual([
      { id: "s1", revision: 1, text: "I'll call John." },
    ]);
  });

  it("drops segments when the transcript shrinks", () => {
    const segmenter = new DictationSegmenter();
    segmenter.update("One. Two. Three.");
    expect(segmenter.segments()).toHaveLength(3);
    const changed = segmenter.update("One. Two.");
    expect(changed).toEqual([]);
    expect(segmenter.segments().map((s) => s.text)).toEqual(["One.", "Two."]);
  });

  it("splits a long run without a sentence end", () => {
    const segmenter = new DictationSegmenter();
    const words = Array.from({ length: 200 }, (_, i) => `word${i}`).join(" ");
    const cut = segmenter.update(words, { pause: true });
    expect(cut.length).toBeGreaterThan(1);
    for (const segment of cut) {
      expect(segment.text.length).toBeLessThanOrEqual(MAX_SEGMENT_CHARS);
    }
    expect(cut.map((s) => s.text).join(" ")).toBe(words);
  });

  it("returns the tail on finish and re-checks segments", () => {
    const segmenter = new DictationSegmenter();
    segmenter.update("First part. Second");
    const { segments, tail } = segmenter.finish(
      "First parts. Second part here"
    );
    expect(segments).toEqual([{ id: "s1", revision: 1, text: "First parts." }]);
    expect(tail).toEqual([
      { id: "tail-1", revision: 0, text: "Second part here" },
    ]);
  });

  it("finishes with no tail when everything is stable", () => {
    const segmenter = new DictationSegmenter();
    segmenter.update("All done.");
    expect(segmenter.finish("All done.").tail).toEqual([]);
  });

  it("splits a long tail on finish", () => {
    const segmenter = new DictationSegmenter();
    const words = Array.from({ length: 200 }, (_, i) => `word${i}`).join(" ");
    const { tail } = segmenter.finish(words);
    expect(tail.length).toBeGreaterThan(1);
    expect(tail.map((s) => s.text).join(" ")).toBe(words);
  });
});
