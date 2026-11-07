import { describe, expect, it } from "bun:test";
import { calendarKeys, meetingKeys } from "@renderer/hooks/query-keys";
import { shouldPersistQuery } from "./query-persistence";

function query(
  queryKey: readonly unknown[],
  status: "success" | "error" | "pending" = "success",
  gcTime = 5 * 60 * 1000
) {
  return {
    queryKey: [...queryKey],
    gcTime,
    state: { status } as never,
  };
}

describe("shouldPersistQuery", () => {
  it("does not persist transcripts or meeting chat", () => {
    expect(shouldPersistQuery(query(meetingKeys.liveTranscript("m1")))).toBe(
      false
    );
    expect(
      shouldPersistQuery(
        query(meetingKeys.liveTranscript("m1"), "success", Infinity)
      )
    ).toBe(false);
    expect(shouldPersistQuery(query(meetingKeys.transcript("m1")))).toBe(false);
    expect(shouldPersistQuery(query(meetingKeys.messages("m1")))).toBe(false);
  });

  it("keeps persisting other successful queries", () => {
    expect(shouldPersistQuery(query(meetingKeys.lists()))).toBe(true);
    expect(shouldPersistQuery(query(meetingKeys.list({ page: 1 })))).toBe(true);
    expect(shouldPersistQuery(query(meetingKeys.detail("m1")))).toBe(true);
    expect(shouldPersistQuery(query(meetingKeys.notes("m1")))).toBe(true);
    expect(shouldPersistQuery(query(calendarKeys.all))).toBe(true);
    // Only meeting keys are filtered, not other features' "transcript" keys.
    expect(shouldPersistQuery(query(["tasks", "transcript", "t1"]))).toBe(true);
  });

  it("still skips failed, pending, and zero-gcTime queries", () => {
    expect(shouldPersistQuery(query(meetingKeys.lists(), "error"))).toBe(false);
    expect(shouldPersistQuery(query(meetingKeys.lists(), "pending"))).toBe(
      false
    );
    expect(shouldPersistQuery(query(meetingKeys.lists(), "success", 0))).toBe(
      false
    );
  });
});
