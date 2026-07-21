import { describe, expect, it } from "bun:test";
import {
  MISSING_OVERVIEW_REFETCH_INTERVAL_MS,
  getMissingOverviewRefetchInterval,
  getMissingTranscriptRefetchInterval,
} from "./use-meeting-queries";

describe("getMissingOverviewRefetchInterval", () => {
  it("keeps checking a completed transcribed meeting until its overview arrives", () => {
    expect(
      getMissingOverviewRefetchInterval({
        brief: null,
        hasTranscription: true,
        status: "COMPLETED",
      })
    ).toBe(MISSING_OVERVIEW_REFETCH_INTERVAL_MS);
  });

  it("stops checking after the overview is present", () => {
    expect(
      getMissingOverviewRefetchInterval({
        brief: "## Overview\nGenerated summary",
        hasTranscription: true,
        status: "COMPLETED",
      })
    ).toBe(false);
  });

  it("does not poll meetings that cannot have an overview yet", () => {
    expect(
      getMissingOverviewRefetchInterval({
        brief: null,
        hasTranscription: false,
        status: "SCHEDULED",
      })
    ).toBe(false);
  });
});

describe("getMissingTranscriptRefetchInterval", () => {
  it("polls while a bot meeting is processing and the transcript is absent", () => {
    expect(
      getMissingTranscriptRefetchInterval(null, {
        status: "PROCESSING",
        hasTranscription: false,
      })
    ).toBe(MISSING_OVERVIEW_REFETCH_INTERVAL_MS);
  });

  it("stops after a transcript arrives or while a meeting is only scheduled", () => {
    expect(
      getMissingTranscriptRefetchInterval(
        { segments: [] },
        { status: "PROCESSING", hasTranscription: true }
      )
    ).toBe(false);
    expect(
      getMissingTranscriptRefetchInterval(null, {
        status: "SCHEDULED",
        hasTranscription: false,
      })
    ).toBe(false);
  });
});
