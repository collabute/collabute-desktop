import { describe, expect, it } from "bun:test";
import {
  formatTranscriptBlockTimestamp,
  getTranscriptDisplayStats,
  normalizeTranscriptText,
  normalizeTranscriptOffsetSeconds,
  resolveFocusBlockId,
} from "./meeting-transcript-view";
import type { MeetingTranscriptResponse } from "@shared/types";

function createLocalIsoString(
  year: number,
  monthIndex: number,
  day: number,
  hour: number,
  minute: number
): string {
  return new Date(year, monthIndex, day, hour, minute).toISOString();
}

describe("transcript timestamp formatting", () => {
  const meetingStartAt = createLocalIsoString(2026, 4, 25, 19, 59);

  it("converts absolute unix seconds into meeting-relative offsets", () => {
    const meetingStartUnix = Math.floor(Date.parse(meetingStartAt) / 1000);
    const absoluteSegmentStart = meetingStartUnix + 100;

    expect(
      normalizeTranscriptOffsetSeconds(absoluteSegmentStart, {
        meetingStartAt,
        durationSeconds: 600,
      })
    ).toBe(100);
  });

  it("formats block timestamps in the viewer's local timezone", () => {
    expect(formatTranscriptBlockTimestamp(100, meetingStartAt)).toMatch(
      /8:00 PM/i
    );
  });

  it("falls back to elapsed time when meeting start is unavailable", () => {
    expect(formatTranscriptBlockTimestamp(100, null)).toBe("1:40");
  });

  it("caps implausible absolute timestamps near the meeting duration", () => {
    expect(
      normalizeTranscriptOffsetSeconds(1_779_725_900, {
        meetingStartAt,
        durationSeconds: 600,
      })
    ).toBeLessThanOrEqual(600 + 120);
  });
});

describe("transcript text display", () => {
  it("normalizes transcript text into a single flowing paragraph", () => {
    expect(normalizeTranscriptText("Hello?\n\nNice   to meet you.")).toBe(
      "Hello? Nice to meet you."
    );
  });
});

describe("transcript display stats", () => {
  it("counts resolved speaker labels instead of raw diarization labels", () => {
    const transcript: MeetingTranscriptResponse = {
      meetingId: "meeting-1",
      fullText: "",
      durationSeconds: 120,
      wordCount: 5,
      segments: [
        {
          id: "segment-1",
          text: "Hello",
          startTime: 0,
          endTime: 1,
          speakerId: null,
          speakerLabel: "them-0",
        },
        {
          id: "segment-2",
          text: "Nice to meet you",
          startTime: 2,
          endTime: 4,
          speakerId: null,
          speakerLabel: "them-1",
        },
      ],
    };

    expect(
      getTranscriptDisplayStats({
        transcript,
        externalCounterpartLabel: "Ava Johnson",
      })?.speakerCount
    ).toBe(1);
  });
});

describe("resolveFocusBlockId", () => {
  const blocks = [
    { id: "s1", segmentIds: ["s1", "s2", "s3"], startTime: 0 },
    { id: "s4", segmentIds: ["s4"], startTime: 30 },
    { id: "s5", segmentIds: ["s5", "s6"], startTime: 60 },
  ];

  it("finds a segment merged into the middle of a block", () => {
    expect(
      resolveFocusBlockId(blocks, { primarySegmentId: "s6", startTime: 0 })
    ).toBe("s5");
    expect(
      resolveFocusBlockId(blocks, { primarySegmentId: "s2", startTime: 99 })
    ).toBe("s1");
  });

  it("falls back to the block whose time range holds the start", () => {
    expect(
      resolveFocusBlockId(blocks, { primarySegmentId: "gone", startTime: 45 })
    ).toBe("s4");
    expect(resolveFocusBlockId(blocks, { startTime: 61 })).toBe("s5");
    expect(resolveFocusBlockId(blocks, { startTime: 30 })).toBe("s4");
  });

  it("returns null without a focus or blocks", () => {
    expect(resolveFocusBlockId(blocks, null)).toBeNull();
    expect(resolveFocusBlockId([], { startTime: 1 })).toBeNull();
  });
});
