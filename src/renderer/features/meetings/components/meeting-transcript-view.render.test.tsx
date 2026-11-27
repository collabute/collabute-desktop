import { describe, expect, it } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import type {
  MeetingActionsResponse,
  MeetingTranscriptResponse,
  TranscriptSegment,
} from "@shared/types";
import { meetingActionKeys } from "@renderer/features/meetings/hooks/use-meeting-actions";
import { DetectedActionNotice } from "./transcript-selection-popover";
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

describe("saved transcript smart actions", () => {
  it("renders blocks as plain transcript lines, without action cards", () => {
    const transcript: MeetingTranscriptResponse = {
      meetingId: "meeting-1",
      fullText: "I'll send the deck tomorrow.",
      durationSeconds: 60,
      wordCount: 5,
      segments: [
        {
          id: "seg-1",
          text: "I'll send the deck tomorrow.",
          startTime: 0,
          endTime: 4,
          speakerLabel: "me",
          speakerId: null,
          speakerDisplayName: "Ana",
        },
      ],
    };
    const queryClient = new QueryClient();
    const actions: MeetingActionsResponse = {
      meetingId: "meeting-1",
      detectedAt: "2026-01-01T00:00:00.000Z",
      model: null,
      actions: [
        {
          id: "action-1",
          meetingId: "meeting-1",
          intent: "COMMITMENT",
          confidence: 0.9,
          routing: "DIRECT",
          status: "PENDING",
          span: {
            segmentId: "seg-1",
            startTime: 0,
            endTime: 4,
            quote: "I'll send the deck tomorrow.",
          },
          proposal: { kind: "CREATE_TASK", title: "Send the deck" },
          createdAt: "2026-01-01T00:00:00.000Z",
        },
      ],
    };
    queryClient.setQueryData(meetingActionKeys.list("meeting-1"), actions);

    const html = renderToStaticMarkup(
      <QueryClientProvider client={queryClient}>
        <TranscriptContent transcript={transcript} meetingId="meeting-1" />
      </QueryClientProvider>
    );

    expect(html).toContain('data-transcript-block-id="seg-1"');
    expect(html).toContain("I&#x27;ll send the deck tomorrow.");
    expect(html).not.toContain("Send the deck<");
    expect(html).not.toContain("Commitment");
    expect(html).not.toContain("Dismiss suggestion");
    const block = html.slice(html.indexOf('data-transcript-block-id="seg-1"'));
    expect(block).not.toContain("<button");
  });
});

describe("jump to source moment", () => {
  it("highlights a segment merged into the middle of a block", () => {
    const transcript: MeetingTranscriptResponse = {
      meetingId: "meeting-1",
      fullText: "",
      durationSeconds: 120,
      wordCount: 12,
      segments: [
        {
          id: "seg-a",
          text: "Morning everyone.",
          startTime: 0,
          endTime: 3,
          speakerLabel: "me",
          speakerId: null,
          speakerDisplayName: "Ana",
        },
        {
          id: "seg-b",
          text: "I will send the deck tomorrow.",
          startTime: 3,
          endTime: 6,
          speakerLabel: "me",
          speakerId: null,
          speakerDisplayName: "Ana",
        },
      ],
    };

    const html = renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <TranscriptContent
          transcript={transcript}
          transcriptFocus={{
            startTime: 3,
            primarySegmentId: "seg-b",
            highlightText: "send the deck",
          }}
        />
      </QueryClientProvider>
    );

    expect(html).toContain('data-transcript-block-id="seg-a"');
    expect(html).not.toContain('data-transcript-block-id="seg-b"');
    expect(html).toMatch(/<mark[^>]*>send the deck<\/mark>/);
  });
});

describe("DetectedActionNotice", () => {
  const detected = {
    id: "sel-1",
    meetingId: "meeting-1",
    intent: "COMMITMENT" as const,
    confidence: 0.9,
    routing: "DIRECT" as const,
    status: "PENDING" as const,
    span: { segmentId: null, startTime: null, endTime: null, quote: "q" },
    proposal: { kind: "CREATE_TASK" as const, title: "Send the deck" },
    createdAt: "2026-01-01T00:00:00.000Z",
  };

  it("offers a button to act on a pending detection", () => {
    const html = renderToStaticMarkup(
      <DetectedActionNotice action={detected} onApprove={() => {}} />
    );
    expect(html).toContain("Send the deck");
    expect(html).toContain("<button");
    expect(html).toContain("Create");
  });

  it("drops the button once the action was acted on", () => {
    const html = renderToStaticMarkup(
      <DetectedActionNotice
        action={{ ...detected, status: "EXECUTED" }}
        onApprove={() => {}}
      />
    );
    expect(html).toContain("Send the deck");
    expect(html).not.toContain("<button");
  });
});
