import { describe, expect, it } from "bun:test";
import { collectPendingSuggestionCountsByMeeting } from "./pending-suggestion-counts";

describe("collectPendingSuggestionCountsByMeeting", () => {
  it("paginates every pending suggestion and groups counts by meeting", async () => {
    const requestedOffsets: number[] = [];
    const pages = new Map([
      [0, [{ sourceMeetingId: "meeting-1" }, { sourceMeetingId: "meeting-2" }]],
      [2, [{ sourceMeetingId: "meeting-1" }, { sourceMeetingId: null }]],
      [4, [{ sourceMeetingId: "meeting-2" }]],
    ]);

    const result = await collectPendingSuggestionCountsByMeeting(
      async ({ offset }) => {
        requestedOffsets.push(offset);
        return pages.get(offset) ?? [];
      },
      2
    );

    expect(requestedOffsets).toEqual([0, 2, 4]);
    expect(result).toEqual({
      "meeting-1": 2,
      "meeting-2": 2,
    });
  });
});
