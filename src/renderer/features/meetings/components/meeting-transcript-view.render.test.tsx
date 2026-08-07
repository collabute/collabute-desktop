import { describe, expect, it } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import type {
  MeetingTranscriptResponse,
  TranscriptSegment,
} from "@shared/types";
import {
  LiveTranscriptContent,
  TranscriptContent,
} from "./meeting-transcript-view";

describe("conference-room transcript presentation", () => {
  it("renders saved transcripts with the standard speaker timeline cards", () => {
    const transcript: MeetingTranscriptResponse = {
      meetingId: "meeting-room-1",
      fullText: "Welcome to the conference room.",
      durationSeconds: 60,
      wordCount: 5,
      segments: [
        {
          id: "saved-room-segment",
          text: "Welcome to the conference room.",
          startTime: 0,
          endTime: 4,
          speakerLabel: "room",
          speakerId: null,
          speakerDisplayName: "Conference room",
        },
      ],
    };
    const queryClient = new QueryClient();

    const html = renderToStaticMarkup(
      <QueryClientProvider client={queryClient}>
        <TranscriptContent transcript={transcript} mode="MEETING_ROOM" />
      </QueryClientProvider>
    );

    expect(html).toContain('data-transcript-block-id="saved-room-segment"');
    expect(html).toContain("Conference room");
    expect(html).toContain("Welcome to the conference room.");
  });

  it("renders live transcripts with the standard speaker timeline cards", () => {
    const segments: TranscriptSegment[] = [
      {
        id: "live-room-segment",
        meetingId: "meeting-room-1",
        text: "This is a live conference-room transcript.",
        speaker: "room",
        speakerDisplayName: "Conference room",
        startTime: 0,
        endTime: 4,
        confidence: 0.98,
        isFinal: true,
        source: "microphone",
      },
    ];

    const html = renderToStaticMarkup(
      <LiveTranscriptContent segments={segments} mode="MEETING_ROOM" />
    );

    expect(html).toContain('data-transcript-block-id="live-room-segment"');
    expect(html).toContain("Conference room");
    expect(html).toContain("This is a live conference-room transcript.");
  });

  it("renders a calm empty live state instead of a loading spinner", () => {
    const connecting = renderToStaticMarkup(
      <LiveTranscriptContent segments={[]} connectionPhase="connecting" />
    );
    const live = renderToStaticMarkup(
      <LiveTranscriptContent segments={[]} connectionPhase="live" />
    );

    expect(connecting).toContain("Getting ready");
    expect(connecting).not.toContain("Listening...");
    expect(live).toContain("Speak to begin the transcript");
    expect(live).not.toContain("Listening...");
  });
});
