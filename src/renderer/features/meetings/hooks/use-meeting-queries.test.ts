import { describe, expect, it } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import { meetingKeys } from "@renderer/hooks/query-keys";
import type { MeetingListResponse } from "@shared/types";
import {
  MISSING_OVERVIEW_REFETCH_INTERVAL_MS,
  MISSING_TRANSCRIPT_FAST_REFETCH_MS,
  getMissingOverviewRefetchInterval,
  getMissingTranscriptRefetchInterval,
} from "./use-meeting-queries";
import {
  getMeetingDeletionErrorMessage,
  optimisticallyRemoveMeetingFromCache,
  restoreMeetingListCache,
} from "../lib/meeting-deletion";

function meetingList(ids: string[]): MeetingListResponse {
  return {
    meetings: ids.map((id) => ({
      id,
      title: `Meeting ${id}`,
    })) as MeetingListResponse["meetings"],
    total: ids.length,
    page: 1,
    limit: 100,
    totalPages: 1,
  };
}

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
    ).toBe(MISSING_TRANSCRIPT_FAST_REFETCH_MS);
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

describe("meeting deletion cache UX", () => {
  it("removes the meeting from every cached list before the request completes", async () => {
    const queryClient = new QueryClient();
    const allMeetingsKey = meetingKeys.list({ page: 1, limit: 100 });
    const completedMeetingsKey = meetingKeys.list({
      page: 1,
      limit: 100,
      status: "COMPLETED",
    });
    queryClient.setQueryData(allMeetingsKey, meetingList(["one", "two"]));
    queryClient.setQueryData(completedMeetingsKey, meetingList(["two"]));

    await optimisticallyRemoveMeetingFromCache(queryClient, "two");

    expect(queryClient.getQueryData<MeetingListResponse>(allMeetingsKey)).toMatchObject({
      meetings: [{ id: "one" }],
      total: 1,
    });
    expect(queryClient.getQueryData<MeetingListResponse>(completedMeetingsKey)).toMatchObject({
      meetings: [],
      total: 0,
    });
  });

  it("restores the exact cached lists when deletion fails", async () => {
    const queryClient = new QueryClient();
    const key = meetingKeys.list({ page: 1, limit: 100 });
    const original = meetingList(["one", "two"]);
    queryClient.setQueryData(key, original);

    const snapshot = await optimisticallyRemoveMeetingFromCache(queryClient, "two");
    restoreMeetingListCache(queryClient, snapshot);

    expect(queryClient.getQueryData(key)).toEqual(original);
  });

  it("turns IPC and server failures into a calm rollback message", () => {
    expect(
      getMeetingDeletionErrorMessage(
        new Error(
          "Error invoking remote method 'meetings:delete': Error: Internal server error"
        )
      )
    ).toBe(
      "We couldn’t delete this meeting. It’s back in your list. Please try again."
    );
  });
});
