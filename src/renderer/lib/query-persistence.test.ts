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
  it("does not persist live transcripts", () => {
    expect(shouldPersistQuery(query(meetingKeys.liveTranscript("m1")))).toBe(
      false
    );
    expect(
      shouldPersistQuery(
        query(meetingKeys.liveTranscript("m1"), "success", Infinity)
      )
    ).toBe(false);
    expect(shouldPersistQuery(query(meetingKeys.liveTranscripts()))).toBe(
      false
    );
  });

  it("keeps persisting other successful queries", () => {
    expect(shouldPersistQuery(query(meetingKeys.lists()))).toBe(true);
    expect(shouldPersistQuery(query(meetingKeys.list({ page: 1 })))).toBe(true);
    expect(shouldPersistQuery(query(meetingKeys.detail("m1")))).toBe(true);
    expect(shouldPersistQuery(query(meetingKeys.notes("m1")))).toBe(true);
    // Saved meeting transcripts and meeting chat persist as on develop.
    expect(shouldPersistQuery(query(meetingKeys.transcript("m1")))).toBe(true);
    expect(shouldPersistQuery(query(meetingKeys.messages("m1")))).toBe(true);
    expect(shouldPersistQuery(query(calendarKeys.all))).toBe(true);
    // Only meeting keys are filtered, not other features' keys.
    expect(
      shouldPersistQuery(query(["tasks", meetingKeys.liveTranscripts()[1]]))
    ).toBe(true);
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
