import { QueryClient } from "@tanstack/react-query";
import { meetingKeys } from "@renderer/hooks/query-keys";
import type { TranscriptSegment } from "@shared/types";
import {
  applyLiveSpeakerNames,
  cacheLiveTranscriptSegment,
  nameLiveSegment,
  upsertLiveTranscriptSegment,
} from "./live-transcript-cache";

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
  it("replaces an interim line with its final and starts the next line fresh", () => {
    let segments: TranscriptSegment[] = [];
    for (const segment of [
      createSegment("a", "hel", false),
      createSegment("a", "hello th", false),
      createSegment("a", "hello there"),
      createSegment("b", "next", false),
    ]) {
      segments = upsertLiveTranscriptSegment(segments, segment);
    }
    expect(segments.map((s) => [s.id, s.text, s.isFinal])).toEqual([
      ["a", "hello there", true],
      ["b", "next", false],
    ]);
  });

  it("drops a line whose final has no words", () => {
    const shown = upsertLiveTranscriptSegment(
      [],
      createSegment("a", "uh", false)
    );
    expect(upsertLiveTranscriptSegment(shown, createSegment("a", ""))).toEqual(
      []
    );
    expect(upsertLiveTranscriptSegment([], createSegment("x", "  "))).toEqual(
      []
    );
  });

  it("never lets a late interim replace its final", () => {
    const settled = [createSegment("a", "hello there")];
    expect(
      upsertLiveTranscriptSegment(settled, createSegment("a", "hello", false))
    ).toBe(settled);
  });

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

  it("upserts like a forward scan: replaces in place or appends", () => {
    const segments = ["a", "b", "c", "d"].map((id) => createSegment(id, id));

    const updatedLast = upsertLiveTranscriptSegment(
      segments,
      createSegment("d", "d2")
    );
    expect(updatedLast.map((item) => item.text)).toEqual(["a", "b", "c", "d2"]);

    const updatedFirst = upsertLiveTranscriptSegment(
      segments,
      createSegment("a", "a2")
    );
    expect(updatedFirst.map((item) => item.text)).toEqual([
      "a2",
      "b",
      "c",
      "d",
    ]);

    const appended = upsertLiveTranscriptSegment(
      segments,
      createSegment("e", "e")
    );
    expect(appended.map((item) => item.id)).toEqual(["a", "b", "c", "d", "e"]);
    expect(upsertLiveTranscriptSegment([], createSegment("x", "x"))).toEqual([
      createSegment("x", "x"),
    ]);

    // Never mutates the input array.
    expect(segments.map((item) => item.text)).toEqual(["a", "b", "c", "d"]);
  });
});

describe("live speaker names", () => {
  function roomSegment(
    id: string,
    speaker: TranscriptSegment["speaker"],
    meetingId = "room-meeting"
  ): TranscriptSegment {
    return { ...createSegment(id, id), meetingId, speaker };
  }

  it("names lines already on screen and later lines from the same voice", () => {
    const queryClient = new QueryClient();
    cacheLiveTranscriptSegment(queryClient, roomSegment("a", "them-0"));
    cacheLiveTranscriptSegment(queryClient, roomSegment("b", "them-1"));

    applyLiveSpeakerNames(queryClient, {
      meetingId: "room-meeting",
      names: { "them-0": "Sara" },
    });
    cacheLiveTranscriptSegment(queryClient, roomSegment("c", "them-0"));

    const lines = queryClient.getQueryData<TranscriptSegment[]>(
      meetingKeys.liveTranscript("room-meeting")
    );
    expect(lines?.map((line) => line.speakerDisplayName)).toEqual([
      "Sara",
      undefined,
      "Sara",
    ]);
  });

  it("ignores names for another meeting", () => {
    const queryClient = new QueryClient();
    cacheLiveTranscriptSegment(
      queryClient,
      roomSegment("a", "them-0", "meeting-a")
    );
    applyLiveSpeakerNames(queryClient, {
      meetingId: "meeting-b",
      names: { "them-0": "Omid" },
    });

    const lines = queryClient.getQueryData<TranscriptSegment[]>(
      meetingKeys.liveTranscript("meeting-a")
    );
    expect(lines?.[0]?.speakerDisplayName).toBeUndefined();
  });

  it("replaces a line's earlier name with the voice's latest one", () => {
    const queryClient = new QueryClient();
    cacheLiveTranscriptSegment(queryClient, {
      ...roomSegment("a", "them-0"),
      speakerDisplayName: "Omid",
    });
    applyLiveSpeakerNames(queryClient, {
      meetingId: "room-meeting",
      names: { "them-0": "Omid" },
    });
    cacheLiveTranscriptSegment(queryClient, roomSegment("b", "them-0"));
    applyLiveSpeakerNames(queryClient, {
      meetingId: "room-meeting",
      names: { "them-0": "Sara" },
    });

    const lines = queryClient.getQueryData<TranscriptSegment[]>(
      meetingKeys.liveTranscript("room-meeting")
    );
    expect(lines?.map((line) => line.speakerDisplayName)).toEqual([
      "Sara",
      "Sara",
    ]);
  });

  it("keeps a line's own name when it was set for that line alone", () => {
    const segment = {
      ...roomSegment("a", "them-0"),
      speakerDisplayName: "Lena",
      speakerNameOverride: true,
    };
    expect(nameLiveSegment(segment, { "them-0": "Sara" })).toBe(segment);
  });

  it("leaves voices the map does not name alone", () => {
    const named = { ...roomSegment("b", "them-2"), speakerDisplayName: "Diego" };
    expect(nameLiveSegment(named, { "them-0": "Sara" })).toBe(named);
    expect(nameLiveSegment(roomSegment("c", "them-2"), { "them-0": "Sara" }))
      .toEqual(roomSegment("c", "them-2"));
  });
});
