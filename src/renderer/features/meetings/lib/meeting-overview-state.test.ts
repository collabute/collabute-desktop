import { describe, expect, it } from "bun:test";
import {
  MEETING_RESULT_VISIBLE_WITHIN_MS,
  hasImmediateMeetingResult,
  resolveMeetingOverviewPresentation,
} from "./meeting-overview-state";

describe("hasImmediateMeetingResult", () => {
  it("treats live words as a result even before persist", () => {
    expect(
      hasImmediateMeetingResult({
        hasPersistedTranscript: false,
        liveSegmentCount: 12,
      })
    ).toBe(true);
  });

  it("requires some captured words", () => {
    expect(
      hasImmediateMeetingResult({
        hasPersistedTranscript: false,
        liveSegmentCount: 0,
      })
    ).toBe(false);
  });
});

describe("resolveMeetingOverviewPresentation", () => {
  it("never hides captured words behind the brief spinner", () => {
    expect(
      resolveMeetingOverviewPresentation({
        status: "PROCESSING",
        hasBrief: false,
        isOverviewStreaming: false,
        isRegenerating: false,
        hasImmediateResult: true,
        processingStartedAt: new Date("2026-09-14T09:37:26.000Z"),
        now: Date.parse("2026-09-14T09:37:27.000Z"),
      })
    ).toBe("transcript-while-brief-pending");
  });

  it("spins only for the first five seconds when nothing is ready", () => {
    const startedAt = "2026-09-14T09:37:26.000Z";
    expect(
      resolveMeetingOverviewPresentation({
        status: "PROCESSING",
        hasBrief: false,
        isOverviewStreaming: true,
        isRegenerating: false,
        hasImmediateResult: false,
        processingStartedAt: startedAt,
        now: Date.parse(startedAt) + 1_000,
      })
    ).toBe("brief-spinner");
    expect(
      resolveMeetingOverviewPresentation({
        status: "PROCESSING",
        hasBrief: false,
        isOverviewStreaming: true,
        isRegenerating: false,
        hasImmediateResult: false,
        processingStartedAt: startedAt,
        now: Date.parse(startedAt) + MEETING_RESULT_VISIBLE_WITHIN_MS,
      })
    ).toBe("brief-retry");
  });

  it("shows the brief as soon as it exists", () => {
    expect(
      resolveMeetingOverviewPresentation({
        status: "PROCESSING",
        hasBrief: true,
        isOverviewStreaming: true,
        isRegenerating: false,
        hasImmediateResult: true,
      })
    ).toBe("streaming-brief");
  });
});
