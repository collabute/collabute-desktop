import { describe, expect, it } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import { meetingKeys } from "@renderer/hooks/query-keys";
import { seedOptimisticLiveMeeting } from "./optimistic-live-meeting";

describe("seedOptimisticLiveMeeting", () => {
  it("seeds a minimal live meeting when cache is empty", () => {
    const queryClient = new QueryClient();
    seedOptimisticLiveMeeting(queryClient, "m-1", "Standup");

    expect(queryClient.getQueryData(meetingKeys.detail("m-1"))).toMatchObject({
      id: "m-1",
      title: "Standup",
      status: "IN_PROGRESS",
      brief: null,
    });
  });

  it("does not overwrite an existing detail cache entry", () => {
    const queryClient = new QueryClient();
    const existing = {
      id: "m-1",
      title: "Existing",
      status: "IN_PROGRESS",
      brief: "Keep me",
    };
    queryClient.setQueryData(meetingKeys.detail("m-1"), existing);

    seedOptimisticLiveMeeting(queryClient, "m-1", "Standup");

    expect(queryClient.getQueryData(meetingKeys.detail("m-1"))).toBe(existing);
  });
});
