import { describe, expect, it } from "bun:test";
import type {
  DetectedAction,
  RecordingState,
  TranscriptSegment,
} from "../../../shared/types";
import { LIVE_CUE_AUTO_COLLAPSE_MS } from "../../../shared/lib/live-cues";
import { LiveCueEngine } from "./live-cue-engine";

function recordingState(
  overrides: Partial<RecordingState> = {}
): RecordingState {
  return {
    status: "recording",
    meetingId: "m1",
    meetingName: "Standup",
    startTime: 0,
    elapsedSeconds: 30,
    isPaused: false,
    audioLevel: 0.2,
    mode: "STANDARD",
    modeConfidence: 1,
    lastMicSpeechAt: 1_000,
    lastSystemSpeechAt: 1_000,
    scheduledStart: null,
    scheduledEnd: null,
    twoAttendeeSpeakerAttribution: true,
    ...overrides,
  };
}

function taskAction(id = "task-1"): DetectedAction {
  return {
    id,
    meetingId: "m1",
    intent: "COMMITMENT",
    confidence: 0.9,
    routing: "DIRECT",
    status: "PENDING",
    span: {
      segmentId: "s1",
      startTime: 1,
      endTime: 2,
      quote: "I will send the deck",
    },
    proposal: { kind: "CREATE_TASK", title: "Send the deck" },
    fromLivePass: true,
    createdAt: "2026-01-01T00:00:00.000Z",
  };
}

function createEngine(
  listActions: () => Promise<DetectedAction[]> = async () => [],
  extras: { judgeCoach?: (text: string, meetingId: string) => Promise<boolean> } = {}
) {
  const timers: Array<{ id: number; callback: () => void; delay: number }> = [];
  let nextId = 1;
  let now = 30_000;

  const engine = new LiveCueEngine({
    listActions: () => listActions(),
    judgeCoach: extras.judgeCoach,
    now: () => now,
    setTimeoutFn: (callback, delay) => {
      const id = nextId;
      nextId += 1;
      timers.push({ id, callback, delay });
      return id;
    },
    clearTimeoutFn: (id) => {
      const index = timers.findIndex((timer) => timer.id === id);
      if (index >= 0) timers.splice(index, 1);
    },
  });

  return {
    engine,
    flush: (delay?: number) => {
      const due = timers.filter((timer) =>
        delay === undefined ? true : timer.delay === delay
      );
      for (const timer of due) {
        timer.callback();
      }
    },
    setNow: (value: number) => {
      now = value;
    },
  };
}

describe("LiveCueEngine", () => {
  it("holds capture until dismiss and then shows the next cue", () => {
    const { engine, flush } = createEngine();
    engine.start({
      meetingId: "m1",
      attendees: [],
      isOneOnOne: true,
      scheduledStart: null,
      scheduledEnd: null,
      recordingStartedAt: 0,
    });
    engine.ingestActions([taskAction()]);
    engine.ingestRecordingState(
      recordingState({
        lastMicSpeechAt: 29_000,
        lastSystemSpeechAt: null,
      })
    );

    expect(engine.getViewState().cue?.kind).toBe("capture");
    flush(LIVE_CUE_AUTO_COLLAPSE_MS);
    expect(engine.getViewState().cue?.kind).toBe("capture");

    engine.dismissCurrent();
    expect(engine.getViewState().cue?.kind).toBe("health");
    expect(engine.getCurrentAction()).toBeNull();
  });

  it("auto-collapses non-capture cues", () => {
    const { engine, flush } = createEngine();
    engine.start({
      meetingId: "m1",
      attendees: [],
      isOneOnOne: true,
      scheduledStart: null,
      scheduledEnd: null,
      recordingStartedAt: 0,
    });
    engine.ingestRecordingState(
      recordingState({
        lastMicSpeechAt: 29_000,
        lastSystemSpeechAt: null,
      })
    );

    expect(engine.getViewState().cue?.kind).toBe("health");
    flush(LIVE_CUE_AUTO_COLLAPSE_MS);
    expect(engine.getViewState().cue).toBeNull();
  });

  it("offers coach on a 1:1 system question and late-join on request", () => {
    const { engine } = createEngine();
    engine.start({
      meetingId: "m1",
      attendees: [{ email: "alex@example.com", displayName: "Alex Kim" }],
      isOneOnOne: true,
      scheduledStart: null,
      scheduledEnd: null,
      recordingStartedAt: 0,
    });
    engine.ingestRecordingState(
      recordingState({ lastMicSpeechAt: 1_000, elapsedSeconds: 40 })
    );

    const asked: TranscriptSegment = {
      id: "q1",
      meetingId: "m1",
      text: "Alex, can you take pricing?",
      speaker: "them-1",
      startTime: 12,
      endTime: 14,
      confidence: 0.9,
      isFinal: true,
      source: "system",
    };
    engine.ingestTranscript(asked);

    expect(engine.getViewState().cue?.kind).toBe("coach");
    expect(engine.getViewState().cue?.quote).toBeNull();
    expect(engine.getViewState().cue?.footnote).toBe("Alex — on this call");

    engine.dismissCurrent();
    engine.ingestRecordingState(recordingState({ elapsedSeconds: 320 }));
    expect(engine.getViewState().canRequestCatchUp).toBe(true);
    engine.requestCatchUp();
    expect(engine.getViewState().cue?.kind).toBe("late_join");
    expect(engine.getViewState().cue?.lines).toEqual([
      "Listening — nothing to recap yet",
    ]);

    engine.dismissCurrent();
    expect(engine.getViewState().cue).toBeNull();
    engine.requestCatchUp();
    expect(engine.getViewState().cue?.kind).toBe("late_join");
  });

  it("lets judgeCoach suppress a regex-looking question", async () => {
    const { engine } = createEngine(async () => [], {
      judgeCoach: async () => false,
    });
    engine.start({
      meetingId: "m1",
      attendees: [],
      isOneOnOne: true,
      scheduledStart: null,
      scheduledEnd: null,
      recordingStartedAt: 0,
    });
    engine.ingestRecordingState(
      recordingState({ lastMicSpeechAt: 1_000, elapsedSeconds: 40 })
    );

    engine.ingestTranscript({
      id: "q-skip",
      meetingId: "m1",
      text: "How are you?",
      speaker: "them-1",
      startTime: 12,
      endTime: 14,
      confidence: 0.9,
      isFinal: true,
      source: "system",
    });
    await Promise.resolve();

    expect(engine.getViewState().cue).toBeNull();
  });

  it("offers coach after judgeCoach accepts a non-regex ask", async () => {
    const { engine } = createEngine(async () => [], {
      judgeCoach: async () => true,
    });
    engine.start({
      meetingId: "m1",
      attendees: [],
      isOneOnOne: true,
      scheduledStart: null,
      scheduledEnd: null,
      recordingStartedAt: 0,
    });
    engine.ingestRecordingState(
      recordingState({ lastMicSpeechAt: 1_000, elapsedSeconds: 40 })
    );

    engine.ingestTranscript({
      id: "q-accept",
      meetingId: "m1",
      text: "Walk me through the pricing change.",
      speaker: "them-1",
      startTime: 12,
      endTime: 14,
      confidence: 0.9,
      isFinal: true,
      source: "system",
    });
    await Promise.resolve();

    expect(engine.getViewState().cue?.kind).toBe("coach");
    expect(engine.getViewState().cue?.title).toBe(
      "Walk me through the pricing change."
    );
  });

  it("skips unchanged ticks and holds auto-collapse while hovered", () => {
    const { engine, flush } = createEngine();
    let emissions = 0;
    engine.onChange(() => {
      emissions += 1;
    });
    engine.start({
      meetingId: "m1",
      attendees: [],
      isOneOnOne: true,
      scheduledStart: null,
      scheduledEnd: null,
      recordingStartedAt: 0,
    });
    engine.ingestRecordingState(
      recordingState({
        lastMicSpeechAt: 29_000,
        lastSystemSpeechAt: null,
      })
    );

    expect(engine.getViewState().cue?.kind).toBe("health");
    const afterHealth = emissions;
    engine.ingestRecordingState(
      recordingState({
        lastMicSpeechAt: 29_000,
        lastSystemSpeechAt: null,
        elapsedSeconds: 31,
      })
    );
    expect(emissions).toBe(afterHealth);

    engine.setCollapseHeld(true);
    flush(LIVE_CUE_AUTO_COLLAPSE_MS);
    expect(engine.getViewState().cue?.kind).toBe("health");

    engine.setCollapseHeld(false);
    flush(LIVE_CUE_AUTO_COLLAPSE_MS);
    expect(engine.getViewState().cue).toBeNull();
  });
});
