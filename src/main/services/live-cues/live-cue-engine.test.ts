import { describe, expect, it } from "bun:test";
import type {
  LiveMomentsRequest,
  LiveMomentsResponse,
  RecordingState,
  TranscriptSegment,
} from "../../../shared/types";
import {
  LIVE_CUE_SHOW_MS,
  LIVE_MOMENTS_MIN_INTERVAL_MS,
  LIVE_RECAP_EMPTY,
  LIVE_RECAP_FAILED,
} from "../../../shared/lib/live-cues";
import { LiveCueEngine } from "./live-cue-engine";

function recordingState(
  overrides: Partial<RecordingState> = {}
): RecordingState {
  return {
    status: "recording",
    meetingId: "m1",
    meetingName: "Standup",
    startTime: 0,
    elapsedSeconds: 120,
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

let segmentSeq = 0;
function line(
  text: string,
  overrides: Partial<TranscriptSegment> = {}
): TranscriptSegment {
  segmentSeq += 1;
  return {
    id: `s${segmentSeq}`,
    meetingId: "m1",
    text,
    speaker: "them-0",
    speakerDisplayName: "Sara",
    startTime: segmentSeq,
    endTime: segmentSeq + 1,
    confidence: 0.9,
    isFinal: true,
    source: "system",
    ...overrides,
  };
}

const LONG =
  "okay so we agreed to go with the annual plan and I will send you the revised quote by Friday so you can review it";

function setup(
  respond: (
    request: LiveMomentsRequest
  ) => Promise<LiveMomentsResponse | null> = async () => ({
    moments: [],
    recap: [],
  })
) {
  const timers: Array<{ id: number; callback: () => void; delay: number }> = [];
  const requests: LiveMomentsRequest[] = [];
  let nextId = 1;
  let now = 200_000;

  const engine = new LiveCueEngine({
    fetchMoments: (request) => {
      requests.push(request);
      return respond(request);
    },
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
  engine.start({ meetingId: "m1", scheduledEnd: null, recordingStartedAt: 0 });

  return {
    engine,
    requests,
    timers,
    advance: (ms: number) => {
      now += ms;
    },
    fireTimers: () => {
      const due = timers.splice(0, timers.length);
      for (const timer of due) timer.callback();
    },
  };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("LiveCueEngine", () => {
  it("shows nothing for plain talk: no channel or catch-up noise", async () => {
    const { engine, requests } = setup();
    engine.ingestRecordingState(
      recordingState({ lastMicSpeechAt: 199_000, lastSystemSpeechAt: 10_000 })
    );
    engine.ingestTranscript(line(LONG));
    await settle();
    expect(requests).toHaveLength(1);
    expect(engine.getViewState().cue).toBeNull();
  });

  it("sends the window with the new lines marked and shows a moment", async () => {
    const { engine, requests } = setup(async () => ({
      moments: [
        {
          kind: "their_action",
          title: "Sara sends the revised quote by Friday",
          speaker: "Sara",
          quote: "I will send you the revised quote by Friday",
        },
      ],
      recap: [],
    }));
    engine.ingestTranscript(line("hi there", { speaker: "me", source: "microphone" }));
    engine.ingestTranscript(line(LONG));
    await settle();

    expect(requests).toHaveLength(1);
    expect(requests[0].mode).toBe("moments");
    expect(requests[0].lines[0]).toEqual({
      speaker: "You",
      isUser: true,
      text: "hi there",
    });
    expect(requests[0].newFrom).toBe(0);
    const cue = engine.getViewState().cue;
    expect(cue).toMatchObject({
      kind: "moment",
      momentKind: "their_action",
      title: "Sara sends the revised quote by Friday",
      footnote: "Sara",
    });
  });

  it("never asks again within the interval, and passes what was shown", async () => {
    const { engine, requests, advance } = setup(async () => ({
      moments: [
        { kind: "decision", title: "Annual plan", speaker: "Sara", quote: "x" },
      ],
      recap: [],
    }));
    engine.ingestTranscript(line(LONG));
    await settle();
    engine.ingestTranscript(line(LONG));
    await settle();
    expect(requests).toHaveLength(1);

    advance(LIVE_MOMENTS_MIN_INTERVAL_MS);
    engine.ingestTranscript(line(LONG));
    await settle();
    expect(requests).toHaveLength(2);
    expect(requests[1].alreadyShown).toEqual(["Annual plan"]);
    // Two lines were reviewed already; the two after them are new.
    expect(requests[1].newFrom).toBe(1);
  });

  it("retries the same lines after a failed request", async () => {
    let fail = true;
    const { engine, requests, advance } = setup(async () =>
      fail ? null : { moments: [], recap: [] }
    );
    engine.ingestTranscript(line(LONG));
    await settle();
    fail = false;
    advance(LIVE_MOMENTS_MIN_INTERVAL_MS);
    engine.ingestRecordingState(recordingState());
    await settle();
    expect(requests).toHaveLength(2);
    expect(requests[1].newFrom).toBe(0);
  });

  it("does not review while paused", async () => {
    const { engine, requests } = setup();
    engine.ingestRecordingState(recordingState({ status: "paused" }));
    engine.ingestTranscript(line(LONG));
    await settle();
    expect(requests).toHaveLength(0);
  });

  it("folds a moment away after its time unless hovered", async () => {
    const { engine, timers, fireTimers } = setup(async () => ({
      moments: [
        { kind: "your_action", title: "Send the deck", speaker: "Sara", quote: "x" },
      ],
      recap: [],
    }));
    engine.ingestTranscript(line(LONG));
    await settle();
    expect(timers.at(-1)?.delay).toBe(LIVE_CUE_SHOW_MS.momentForYou);
    engine.setCollapseHeld(true);
    expect(timers).toHaveLength(0);
    engine.setCollapseHeld(false);
    fireTimers();
    expect(engine.getViewState().cue).toBeNull();
  });

  it("drops answers that arrive after the recording stopped", async () => {
    let resolve: (value: LiveMomentsResponse) => void = () => {};
    const { engine } = setup(
      () =>
        new Promise<LiveMomentsResponse>((done) => {
          resolve = done;
        })
    );
    engine.ingestTranscript(line(LONG));
    engine.stop();
    resolve({
      moments: [{ kind: "decision", title: "Late", speaker: null, quote: "x" }],
      recap: [],
    });
    await settle();
    expect(engine.getViewState().cue).toBeNull();
  });

  it("reports a silent channel once, and only after minutes", () => {
    const { engine, advance } = setup();
    engine.ingestRecordingState(
      recordingState({ lastMicSpeechAt: 5_000, lastSystemSpeechAt: null })
    );
    expect(engine.getViewState().cue?.healthCode).toBe("no_system_audio");
    engine.dismissCurrent();
    advance(60_000);
    engine.ingestRecordingState(
      recordingState({ lastMicSpeechAt: 5_000, lastSystemSpeechAt: null })
    );
    expect(engine.getViewState().cue).toBeNull();
  });

  it("recaps the last few minutes on request", async () => {
    let resolve: (value: LiveMomentsResponse) => void = () => {};
    const { engine, requests } = setup((request) =>
      request.mode === "recap"
        ? new Promise<LiveMomentsResponse>((done) => {
            resolve = done;
          })
        : Promise.resolve({ moments: [], recap: [] })
    );
    engine.ingestRecordingState(recordingState({ elapsedSeconds: 30 }));
    expect(engine.getViewState().canRequestCatchUp).toBe(false);
    engine.ingestRecordingState(recordingState({ elapsedSeconds: 120 }));
    expect(engine.getViewState().canRequestCatchUp).toBe(false);
    engine.ingestTranscript(line(LONG));
    await settle();
    expect(engine.getViewState().canRequestCatchUp).toBe(true);

    const pending = engine.requestCatchUp();
    expect(pending.cue).toMatchObject({ kind: "recap", pending: true });
    expect(pending.canRequestCatchUp).toBe(false);
    resolve({ moments: [], recap: ["Sara sends the quote Friday"] });
    await settle();
    expect(requests.at(-1)?.mode).toBe("recap");
    expect(engine.getViewState().cue).toMatchObject({
      kind: "recap",
      pending: false,
      lines: ["Sara sends the quote Friday"],
    });
    const recapId = engine.getViewState().cue?.id ?? "";
    expect(engine.claimSave(recapId)).toEqual({
      meetingId: "m1",
      lines: ["Sara sends the quote Friday"],
    });
  });

  it("falls back to recent moments, then to plain copy", async () => {
    let recap: string[] | null = [];
    const { engine, advance } = setup(async (request) =>
      request.mode === "recap"
        ? recap === null
          ? null
          : { moments: [], recap }
        : {
            moments: [
              { kind: "date", title: "Due Jan 15", speaker: "Sara", quote: "x" },
            ],
            recap: [],
          }
    );
    engine.ingestRecordingState(recordingState());
    engine.ingestTranscript(line(LONG));
    await settle();
    engine.requestCatchUp();
    await settle();
    expect(engine.getViewState().cue?.lines).toEqual(["Due Jan 15"]);

    advance(10 * 60_000);
    engine.requestCatchUp();
    await settle();
    // Nothing said in the last five minutes: no request, plain copy.
    expect(engine.getViewState().cue?.lines).toEqual([LIVE_RECAP_EMPTY]);

    engine.ingestTranscript(line(LONG));
    recap = null;
    engine.requestCatchUp();
    await settle();
    expect(engine.getViewState().cue?.lines).toEqual([LIVE_RECAP_FAILED]);
  });

  it("saves only the clicked cue, once", async () => {
    const { engine } = setup(async () => ({
      moments: [
        { kind: "decision", title: "Annual plan", speaker: "Sara", quote: "x" },
      ],
      recap: [],
    }));
    expect(engine.claimSave("moment:annual plan", "Decision")).toBeNull();
    engine.ingestTranscript(line(LONG));
    await settle();
    const id = engine.getViewState().cue?.id ?? "";
    expect(engine.claimSave("moment:something else", "Decision")).toBeNull();
    expect(engine.claimSave(id, "Decision")).toEqual({
      meetingId: "m1",
      lines: ["Decision: Annual plan (Sara)"],
    });
    expect(engine.claimSave(id, "Decision")).toBeNull();
    engine.releaseSave(id);
    expect(engine.claimSave(id, "Decision")).not.toBeNull();
  });

  it("does not bring back a saved moment after a preempt", async () => {
    const { engine } = setup(async () => ({
      moments: [
        { kind: "decision", title: "Annual plan", speaker: "Sara", quote: "x" },
      ],
      recap: [],
    }));
    engine.ingestRecordingState(recordingState());
    engine.ingestTranscript(line(LONG));
    await settle();
    const id = engine.getViewState().cue?.id ?? "";
    engine.claimSave(id);
    engine.requestCatchUp();
    await settle();
    engine.dismissCurrent();
    expect(engine.getViewState().cue).toBeNull();
  });

  it("keeps a corrected line reviewed so later lines aren't resent", async () => {
    const { engine, requests, advance } = setup();
    const first = line(LONG);
    engine.ingestTranscript(first);
    await settle();
    engine.ingestTranscript({ ...first, text: `${LONG} indeed` });
    engine.ingestTranscript(line(LONG));
    advance(LIVE_MOMENTS_MIN_INTERVAL_MS);
    engine.ingestRecordingState(recordingState());
    await settle();
    expect(requests).toHaveLength(2);
    expect(requests[1].newFrom).toBe(1);
  });
});
