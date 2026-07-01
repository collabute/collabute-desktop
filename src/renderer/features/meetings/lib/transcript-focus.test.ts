import { describe, expect, it } from "bun:test";
import {
  buildTranscriptFocusFromSearch,
  buildTranscriptFocusFromSuggestion,
  findHighlightRange,
  selectSegmentsInContextWindow,
} from "./transcript-focus";

describe("transcript focus helpers", () => {
  it("builds focus metadata from search citations", () => {
    expect(
      buildTranscriptFocusFromSearch({
        startTime: 120,
        endTime: 145,
        primarySegmentId: "segment-1",
        highlightText: "Ship the release by Friday",
        extractedItemType: "action",
        extractedItemId: "suggestion-1",
      })
    ).toEqual({
      startTime: 120,
      endTime: 145,
      primarySegmentId: "segment-1",
      segmentIds: null,
      highlightText: "Ship the release by Friday",
      extractedItemType: "action",
      extractedItemId: "suggestion-1",
    });
  });

  it("builds focus metadata from action item citations", () => {
    expect(
      buildTranscriptFocusFromSuggestion({
        suggestionId: "suggestion-1",
        sourceSegmentId: "segment-2",
        sourceStartTime: 90,
        sourceEndTime: 96,
        sourceContext: "Can you send the recap?",
      })
    ).toEqual({
      startTime: 90,
      endTime: 96,
      primarySegmentId: "segment-2",
      highlightText: "Can you send the recap?",
      extractedItemType: "action",
      extractedItemId: "suggestion-1",
    });
  });

  it("selects segments inside a 30 second context window", () => {
    const segments = [
      { id: "a", text: "before", startTime: 10, endTime: 20 },
      { id: "b", text: "match", startTime: 100, endTime: 110 },
      { id: "c", text: "after", startTime: 200, endTime: 210 },
    ];

    expect(
      selectSegmentsInContextWindow(segments, {
        startTime: 100,
        endTime: 110,
      }).map((segment) => segment.id)
    ).toEqual(["b"]);
  });

  it("finds highlight ranges inside transcript text", () => {
    expect(
      findHighlightRange(
        "We agreed to ship the release by Friday.",
        "ship the release by Friday"
      )
    ).toEqual({
      start: 13,
      end: 39,
    });
  });
});
