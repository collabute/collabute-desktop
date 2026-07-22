import { QueryClient } from "@tanstack/react-query";
import { meetingKeys } from "@renderer/hooks/query-keys";
import type { TranscriptSegment } from "@shared/types";
import { cacheLiveTranscriptSegment } from "./live-transcript-cache";

function createSegment(
  id: string,
  text: string,
  isFinal = true
): TranscriptSegment {
  return {
    id,
    meetingId: "meeting-1",
    text,
    speaker: "me",
    startTime: 0,
    endTime: 1,
    confidence: 1,
    isFinal,
    source: "microphone",
  };
}

describe("live transcript cache", () => {
  it("keeps previous and newly received segments while meeting detail is closed", () => {
    const queryClient = new QueryClient();

    cacheLiveTranscriptSegment(
      queryClient,
      createSegment("segment-1", "first")
    );

    // MeetingDetail can unmount here while App continues receiving events.
    cacheLiveTranscriptSegment(
      queryClient,
      createSegment("segment-2", "second")
    );

    expect(
      queryClient.getQueryData<TranscriptSegment[]>(
        meetingKeys.liveTranscript("meeting-1")
      )
    ).toEqual([
      expect.objectContaining({ id: "segment-1", text: "first" }),
      expect.objectContaining({ id: "segment-2", text: "second" }),
    ]);
  });

  it("updates an interim segment without duplicating it", () => {
    const queryClient = new QueryClient();

    cacheLiveTranscriptSegment(
      queryClient,
      createSegment("segment-1", "partial", false)
    );
    cacheLiveTranscriptSegment(
      queryClient,
      createSegment("segment-1", "complete", true)
    );

    expect(
      queryClient.getQueryData<TranscriptSegment[]>(
        meetingKeys.liveTranscript("meeting-1")
      )
    ).toEqual([
      expect.objectContaining({
        id: "segment-1",
        text: "complete",
        isFinal: true,
      }),
    ]);
  });
});
