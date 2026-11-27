import { describe, expect, it } from "bun:test";
import type {
  DetectedAction,
  LiveCue,
  TranscriptSegment,
} from "../types";
import {
  boundsOnRecordingPillEdge,
  buildLateJoinLines,
  captureCueFromAction,
  clampRecordingPillBounds,
  deriveLiveHealthCodes,
  enqueueLiveCue,
  enrichLiveCueFootnote,
  healthCueFromCode,
  isQuestionText,
  isVerticalRecordingPillEdge,
  LIVE_CUE_QUEUE_CAP,
  passesCoachEligibility,
  liveCueSuccessLabel,
  nearestRecordingPillEdge,
  RECORDING_PILL_COLLAPSED,
  RECORDING_PILL_EDGE_GAP,
  RECORDING_PILL_MAX,
  selectLiveCaptureActions,
  shouldAutoLateJoin,
  shouldOfferCoach,
  shouldPreempt,
  shouldProtectRecordingPill,
  visibleCueQuote,
} from "./live-cues";

function action(
  overrides: Partial<DetectedAction> & Pick<DetectedAction, "id" | "intent">
): DetectedAction {
  return {
    meetingId: "m1",
    confidence: 0.9,
    routing: "DIRECT",
    status: "PENDING",
    span: { segmentId: null, startTime: null, endTime: null, quote: "quote" },
    proposal: { kind: "CREATE_TASK", title: "Follow up" },
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function segment(
  overrides: Partial<TranscriptSegment> = {}
): TranscriptSegment {
  return {
    id: "s1",
    meetingId: "m1",
    text: "Can you send the deck?",
    speaker: "them-1",
    startTime: 1,
    endTime: 2,
    confidence: 0.9,
    isFinal: true,
    source: "system",
    ...overrides,
  };
}

function cue(kind: LiveCue["kind"], id = kind): LiveCue {
  return {
    id,
    kind,
    title: kind,
    holdsUntilAction: kind === "capture",
  };
}

describe("live cue queue", () => {
  it("orders by health, capture, coach, late-join and dedupes", () => {
    const seen = new Set<string>();
    let queue: LiveCue[] = [];
    queue = enqueueLiveCue(queue, null, cue("late_join"), seen).queue;
    queue = enqueueLiveCue(queue, null, cue("capture"), seen).queue;
    queue = enqueueLiveCue(queue, null, cue("health"), seen).queue;
    queue = enqueueLiveCue(queue, null, cue("capture"), seen).queue;

    expect(queue.map((item) => item.kind)).toEqual([
      "health",
      "capture",
      "late_join",
    ]);
  });

  it("caps the queue and rejects the incoming lowest-priority overflow", () => {
    const seen = new Set<string>();
    let queue: LiveCue[] = [];
    for (let index = 0; index < LIVE_CUE_QUEUE_CAP; index += 1) {
      queue = enqueueLiveCue(
        queue,
        null,
        cue("health", `health-${index}`),
        seen
      ).queue;
    }

    const rejected = enqueueLiveCue(
      queue,
      null,
      cue("late_join", "late-overflow"),
      seen
    );
    expect(rejected.accepted).toBe(false);
    expect(rejected.queue).toHaveLength(LIVE_CUE_QUEUE_CAP);
  });

  it("never preempts a capture that still needs an action", () => {
    expect(shouldPreempt(cue("capture"), cue("health"))).toBe(false);
    expect(shouldPreempt(cue("coach"), cue("health"))).toBe(true);
    expect(shouldPreempt(cue("health"), cue("late_join"))).toBe(false);
  });
});

describe("live health", () => {
  it("waits for warmup before channel imbalance", () => {
    expect(
      deriveLiveHealthCodes({
        now: 10_000,
        recordingStartedAt: 0,
        lastMicSpeechAt: 9_000,
        lastSystemSpeechAt: null,
        mode: "STANDARD",
        scheduledEnd: null,
      })
    ).toEqual([]);
  });

  it("reports mic-only, meeting-room, and calendar ending", () => {
    expect(
      deriveLiveHealthCodes({
        now: 30_000,
        recordingStartedAt: 0,
        lastMicSpeechAt: 29_000,
        lastSystemSpeechAt: null,
        mode: "MEETING_ROOM",
        scheduledEnd: new Date(30_000 + 60_000).toISOString(),
      })
    ).toEqual(["meeting_room", "mic_only", "calendar_ending"]);
  });

  it("reports system-only when only call audio is recent", () => {
    expect(
      deriveLiveHealthCodes({
        now: 30_000,
        recordingStartedAt: 0,
        lastMicSpeechAt: null,
        lastSystemSpeechAt: 29_000,
        mode: "STANDARD",
        scheduledEnd: null,
      })
    ).toEqual(["system_only"]);
  });
});

describe("live coach", () => {
  it("requires a 1:1 system question while the mic is quiet", () => {
    expect(
      shouldOfferCoach({
        segment: segment(),
        now: 20_000,
        lastMicSpeechAt: 1_000,
        isOneOnOne: true,
        mode: "STANDARD",
      })
    ).toBe(true);
  });

  it("skips meeting-room and non-questions", () => {
    expect(isQuestionText("Sounds good.")).toBe(false);
    expect(
      shouldOfferCoach({
        segment: segment(),
        now: 20_000,
        lastMicSpeechAt: 1_000,
        isOneOnOne: true,
        mode: "MEETING_ROOM",
      })
    ).toBe(false);
    expect(
      passesCoachEligibility({
        segment: segment({ text: "Sounds good." }),
        now: 20_000,
        lastMicSpeechAt: 1_000,
        isOneOnOne: true,
        mode: "STANDARD",
      })
    ).toBe(true);
  });

  it("skips the empty final that clears an interim line", () => {
    expect(
      passesCoachEligibility({
        segment: segment({ text: "  " }),
        now: 20_000,
        lastMicSpeechAt: 1_000,
        isOneOnOne: true,
        mode: "STANDARD",
      })
    ).toBe(false);
  });
});

describe("late join and memory", () => {
  it("names who was heard by the voice's latest live name", () => {
    const lines = buildLateJoinLines({
      segments: [
        segment({ id: "s1", speaker: "them-0", speakerDisplayName: "Omid" }),
        segment({
          id: "s2",
          speaker: "them-1",
          speakerDisplayName: "Lena",
          speakerNameOverride: true,
        }),
      ],
      actions: [],
      speakerNames: { "them-0": "Sara", "them-1": "Diego" },
    });
    expect(lines).toEqual(["Heard Sara, Lena"]);
  });

  it("builds three catch-up lines and late-join gates", () => {
    const lines = buildLateJoinLines({
      segments: [segment({ speakerDisplayName: "Alex" })],
      actions: [
        action({
          id: "a1",
          intent: "DECISION",
          proposal: { kind: "LOG_DECISION", title: "Ship Friday" },
        }),
        action({
          id: "a2",
          intent: "OPEN_QUESTION",
          proposal: { kind: "SAVE_NOTE", title: "Who owns pricing?" },
        }),
      ],
    });
    expect(lines).toEqual([
      "Heard Alex",
      "Ship Friday",
      "Who owns pricing?",
    ]);
    expect(buildLateJoinLines({ segments: [], actions: [] })).toEqual([
      "Listening — nothing to recap yet",
    ]);
    expect(
      shouldAutoLateJoin({
        now: 20 * 60_000,
        recordingStartedAt: 20 * 60_000,
        scheduledStart: new Date(0).toISOString(),
        elapsedSeconds: 0,
        hasHeardSpeech: false,
        alreadyAuto: false,
      })
    ).toBe(true);
  });

  it("enriches a known attendee without inventing task counts", () => {
    expect(
      enrichLiveCueFootnote({
        title: "Ask Alex for the deck",
        attendees: [{ email: "alex@example.com", displayName: "Alex Kim" }],
      })
    ).toBe("Alex — on this call");
  });
});

describe("pill bounds and capture filter", () => {
  it("snaps to the four edge midpoints and grows inward", () => {
    const workArea = { x: 0, y: 25, width: 1440, height: 875 };
    expect(nearestRecordingPillEdge({ x: 720, y: 890 }, workArea)).toBe("bottom");
    expect(nearestRecordingPillEdge({ x: 720, y: 40 }, workArea)).toBe("top");
    expect(nearestRecordingPillEdge({ x: 20, y: 400 }, workArea)).toBe("left");
    expect(nearestRecordingPillEdge({ x: 1420, y: 400 }, workArea)).toBe("right");
    expect(isVerticalRecordingPillEdge("left")).toBe(true);
    expect(isVerticalRecordingPillEdge("bottom")).toBe(false);

    const size = { width: 80, height: 28 };
    const bottom = boundsOnRecordingPillEdge("bottom", size, workArea);
    expect(bottom.x + bottom.width / 2).toBe(720);
    expect(bottom.y + bottom.height).toBe(900 - RECORDING_PILL_EDGE_GAP);

    const left = boundsOnRecordingPillEdge("left", { width: 28, height: 80 }, workArea);
    expect(left.x).toBe(RECORDING_PILL_EDGE_GAP);
    expect(left.y).toBe(Math.round(workArea.y + (workArea.height - 80) / 2));

    expect(clampRecordingPillBounds({ width: 10, height: 10 })).toEqual(
      RECORDING_PILL_COLLAPSED
    );
    expect(clampRecordingPillBounds({ width: 9_999, height: 9_999 })).toEqual(
      RECORDING_PILL_MAX
    );
    expect(clampRecordingPillBounds({ width: 200.2, height: 80.6 })).toEqual({
      width: 201,
      height: 81,
    });
    expect(healthCueFromCode("mic_only").kind).toBe("health");
    expect(visibleCueQuote({
      id: "coach:1",
      kind: "coach",
      title: "Can you take pricing?",
      quote: "Can you take pricing?",
      holdsUntilAction: false,
    })).toBeNull();
    expect(liveCueSuccessLabel("CREATE_TASK")).toBe("Created");
    expect(shouldProtectRecordingPill(true)).toBe(true);
    expect(shouldProtectRecordingPill(false)).toBe(false);
  });

  it("prefers live-pass DIRECT actions and skips ASK_AI", () => {
    const selected = selectLiveCaptureActions([
      action({
        id: "chat",
        intent: "OPEN_QUESTION",
        routing: "CHAT",
        proposal: { kind: "ASK_AI", title: "Ask" },
      }),
      action({
        id: "old",
        intent: "COMMITMENT",
        fromLivePass: false,
      }),
      action({
        id: "live",
        intent: "COMMITMENT",
        fromLivePass: true,
        proposal: { kind: "CREATE_TASK", title: "Do it" },
      }),
    ]);
    expect(selected.map((item) => item.id)).toEqual(["live"]);
    expect(captureCueFromAction(selected[0]!).verb).toBe("Create");
    expect(healthCueFromCode("mic_only").title).toBe("We only hear you");
  });

  it("does not surface a duplicate of an action already shown", () => {
    const first = action({
      id: "first",
      intent: "COMMITMENT",
      fromLivePass: true,
      createdAt: "2026-01-01T00:00:01.000Z",
      proposal: { kind: "CREATE_TASK", title: "Send the deck" },
    });
    const duplicate = action({
      id: "dup",
      intent: "COMMITMENT",
      fromLivePass: true,
      createdAt: "2026-01-01T00:00:05.000Z",
      proposal: { kind: "CREATE_TASK", title: "send the deck!" },
    });
    expect(
      selectLiveCaptureActions([first, duplicate]).map((item) => item.id)
    ).toEqual(["first"]);
    expect(
      selectLiveCaptureActions([
        { ...first, status: "EXECUTED" },
        duplicate,
      ]).map((item) => item.id)
    ).toEqual([]);
  });

  it("keeps cues for different kinds with the same title", () => {
    const task = action({
      id: "task",
      intent: "COMMITMENT",
      fromLivePass: true,
      proposal: { kind: "CREATE_TASK", title: "Send the deck" },
    });
    const note = action({
      id: "note",
      intent: "COMMITMENT",
      fromLivePass: true,
      proposal: { kind: "SAVE_NOTE", title: "Send the deck" },
    });
    expect(
      selectLiveCaptureActions([task, note]).map((item) => item.id)
    ).toEqual(["task", "note"]);
  });
});
