import { describe, expect, it } from "bun:test";
import type { LiveCue, LiveMoment, TranscriptSegment } from "../types";
import {
  appendNoteBullets,
  boundsOnRecordingPillEdge,
  buildMomentsWindow,
  clampRecordingPillBounds,
  deriveLiveHealthCodes,
  enqueueLiveCue,
  freshMoments,
  healthCueFromCode,
  isVerticalRecordingPillEdge,
  LIVE_CUE_QUEUE_CAP,
  LIVE_CUE_SHOW_MS,
  LIVE_HEALTH_SILENT_CHANNEL_MS,
  LIVE_MOMENTS_MIN_INTERVAL_MS,
  liveCueNoteLines,
  liveCueShowMs,
  liveSpeakerLabel,
  momentCueFromMoment,
  nearestRecordingPillEdge,
  RECORDING_PILL_COLLAPSED,
  RECORDING_PILL_EDGE_GAP,
  RECORDING_PILL_MAX,
  shouldPreempt,
  shouldProtectRecordingPill,
  shouldReviewMoments,
} from "./live-cues";

function moment(overrides: Partial<LiveMoment> = {}): LiveMoment {
  return {
    kind: "decision",
    title: "Going with the annual plan",
    speaker: "Sara",
    quote: "let's go with annual",
    ...overrides,
  };
}

function cue(id: string, kind: LiveCue["kind"]): LiveCue {
  return { id, kind, title: id };
}

describe("live health", () => {
  const base = {
    recordingStartedAt: 0,
    mode: "STANDARD" as const,
    scheduledEnd: null,
  };

  it("never fires on turn-taking: both channels heard means no cue", () => {
    expect(
      deriveLiveHealthCodes({
        ...base,
        now: 10 * 60_000,
        // Only the user spoke recently; the other side spoke minutes ago.
        lastMicSpeechAt: 10 * 60_000 - 1_000,
        lastSystemSpeechAt: 60_000,
      })
    ).toEqual([]);
  });

  it("flags a channel that never carried speech, after a few minutes", () => {
    const now = LIVE_HEALTH_SILENT_CHANNEL_MS;
    expect(
      deriveLiveHealthCodes({
        ...base,
        now: now - 1,
        lastMicSpeechAt: 5_000,
        lastSystemSpeechAt: null,
      })
    ).toEqual([]);
    expect(
      deriveLiveHealthCodes({
        ...base,
        now,
        lastMicSpeechAt: 5_000,
        lastSystemSpeechAt: null,
      })
    ).toEqual(["no_system_audio"]);
    // A muted listener is normal: a silent mic is never reported.
    expect(
      deriveLiveHealthCodes({
        ...base,
        now: now * 10,
        lastMicSpeechAt: null,
        lastSystemSpeechAt: 5_000,
      })
    ).toEqual([]);
  });

  it("skips missing system audio in a meeting room", () => {
    expect(
      deriveLiveHealthCodes({
        ...base,
        mode: "MEETING_ROOM",
        now: 30 * 60_000,
        lastMicSpeechAt: 5_000,
        lastSystemSpeechAt: null,
      })
    ).toEqual([]);
  });

  it("warns two minutes before the calendar end", () => {
    expect(
      deriveLiveHealthCodes({
        ...base,
        now: Date.parse("2026-12-07T10:28:30.000Z"),
        lastMicSpeechAt: 1,
        lastSystemSpeechAt: 1,
        scheduledEnd: "2026-12-07T10:30:00.000Z",
      })
    ).toEqual(["calendar_ending"]);
  });

  it("builds a health cue with a hint", () => {
    const health = healthCueFromCode("no_system_audio");
    expect(health.kind).toBe("health");
    expect(health.footnote).toContain("system audio");
  });
});

describe("live moments", () => {
  it("reviews after enough words, or a pause, but never too often", () => {
    expect(
      shouldReviewMoments({
        now: 100_000,
        newWords: 30,
        lastRequestAt: null,
        lastSpeechAt: 100_000,
      })
    ).toBe(true);
    expect(
      shouldReviewMoments({
        now: 100_000,
        newWords: 30,
        lastRequestAt: 100_000 - LIVE_MOMENTS_MIN_INTERVAL_MS + 1,
        lastSpeechAt: 100_000,
      })
    ).toBe(false);
    // A short remark waits for a pause.
    expect(
      shouldReviewMoments({
        now: 100_000,
        newWords: 8,
        lastRequestAt: null,
        lastSpeechAt: 99_000,
      })
    ).toBe(false);
    expect(
      shouldReviewMoments({
        now: 100_000,
        newWords: 8,
        lastRequestAt: null,
        lastSpeechAt: 80_000,
      })
    ).toBe(true);
    expect(
      shouldReviewMoments({
        now: 100_000,
        newWords: 0,
        lastRequestAt: null,
        lastSpeechAt: 0,
      })
    ).toBe(false);
  });

  it("windows the newest lines and points at the first unreviewed one", () => {
    const items = Array.from({ length: 50 }, (_, index) => ({
      text: `line ${index}`,
      reviewed: index < 45,
    }));
    const { window, newFrom } = buildMomentsWindow({
      items,
      textOf: (item) => item.text,
      isReviewed: (item) => item.reviewed,
      maxLines: 10,
    });
    expect(window).toHaveLength(10);
    expect(window[0].text).toBe("line 40");
    expect(window[newFrom].text).toBe("line 45");

    const long = buildMomentsWindow({
      items: [
        { text: "a".repeat(500), reviewed: true },
        { text: "b".repeat(500), reviewed: false },
      ],
      textOf: (item) => item.text,
      isReviewed: (item) => item.reviewed,
      maxChars: 600,
    });
    expect(long.window).toHaveLength(1);
    expect(long.newFrom).toBe(0);
  });

  it("labels the user, named voices and numbered voices", () => {
    const segment = (
      speaker: TranscriptSegment["speaker"],
      extra: Partial<TranscriptSegment> = {}
    ) => ({ speaker, source: "system" as const, ...extra });
    expect(liveSpeakerLabel(segment("me"))).toEqual({
      speaker: "You",
      isUser: true,
    });
    expect(liveSpeakerLabel(segment("them-1"))).toEqual({
      speaker: "Speaker 2",
      isUser: false,
    });
    expect(
      liveSpeakerLabel(segment("them-1", { speakerDisplayName: "Old" }), {
        "them-1": "Sara",
      }).speaker
    ).toBe("Sara");
    expect(
      liveSpeakerLabel(
        segment("them-1", {
          speakerDisplayName: "Pinned",
          speakerNameOverride: true,
        }),
        { "them-1": "Sara" }
      ).speaker
    ).toBe("Pinned");
  });

  it("drops moments already shown, reworded overlaps and repeats", () => {
    const fresh = freshMoments(
      [
        moment({ title: "Going with the annual plan!" }),
        moment({ title: "Annual plan" }),
        moment({ kind: "date", title: "Contract due Jan 15" }),
        moment({ kind: "date", title: "contract due jan 15" }),
        moment({ title: "  " }),
      ],
      ["Going with the annual plan"]
    );
    expect(fresh.map((item) => item.title)).toEqual(["Contract due Jan 15"]);
  });

  it("turns a moment into a cue that shows who said it", () => {
    const fromThem = momentCueFromMoment(moment());
    expect(fromThem).toMatchObject({
      kind: "moment",
      momentKind: "decision",
      footnote: "Sara",
    });
    expect(momentCueFromMoment(moment({ speaker: "You" })).footnote).toBeNull();
    expect(liveCueShowMs(fromThem)).toBe(LIVE_CUE_SHOW_MS.moment);
    expect(
      liveCueShowMs(momentCueFromMoment(moment({ kind: "your_action" })))
    ).toBe(LIVE_CUE_SHOW_MS.momentForYou);
  });
});

describe("saving to notes", () => {
  it("writes a labeled line for a moment and the bullets of a recap", () => {
    expect(liveCueNoteLines(momentCueFromMoment(moment()), "Decision")).toEqual(
      ["Decision: Going with the annual plan (Sara)"]
    );
    expect(
      liveCueNoteLines({
        id: "recap:1",
        kind: "recap",
        title: "Last few minutes",
        lines: ["Sara wants a quote", " "],
      })
    ).toEqual(["Sara wants a quote"]);
    expect(
      liveCueNoteLines({
        id: "recap:2",
        kind: "recap",
        title: "Last few minutes",
        lines: [],
        pending: true,
      })
    ).toEqual([]);
    expect(liveCueNoteLines(healthCueFromCode("calendar_ending"))).toEqual([]);
  });

  it("appends bullets, continuing a list and spacing after prose", () => {
    expect(appendNoteBullets("", ["One"])).toBe("- One");
    expect(appendNoteBullets("My notes\n", ["One"])).toBe("My notes\n\n- One");
    expect(appendNoteBullets("- One", ["Two", "Three"])).toBe(
      "- One\n- Two\n- Three"
    );
    expect(appendNoteBullets("Keep", [" "])).toBe("Keep");
  });
});

describe("live cue queue", () => {
  it("orders recap, health, moment and dedupes", () => {
    const seen = new Set<string>();
    let queue: LiveCue[] = [];
    for (const incoming of [
      cue("m1", "moment"),
      cue("h1", "health"),
      cue("r1", "recap"),
      cue("m1", "moment"),
    ]) {
      queue = enqueueLiveCue(queue, null, incoming, seen).queue;
    }
    expect(queue.map((item) => item.id)).toEqual(["r1", "h1", "m1"]);
  });

  it("caps the queue and rejects the lowest-priority overflow", () => {
    let queue: LiveCue[] = [];
    for (let index = 0; index < LIVE_CUE_QUEUE_CAP; index += 1) {
      queue = enqueueLiveCue(queue, null, cue(`m${index}`, "moment"), new Set())
        .queue;
    }
    const rejected = enqueueLiveCue(queue, null, cue("late", "moment"), new Set());
    expect(rejected.accepted).toBe(false);
    const health = enqueueLiveCue(queue, null, cue("h", "health"), new Set());
    expect(health.accepted).toBe(true);
    expect(health.queue[0].id).toBe("h");
    expect(health.queue).toHaveLength(LIVE_CUE_QUEUE_CAP);
  });

  it("lets health and recap preempt a moment, not the other way", () => {
    expect(shouldPreempt(cue("m", "moment"), cue("h", "health"))).toBe(true);
    expect(shouldPreempt(cue("h", "health"), cue("r", "recap"))).toBe(true);
    expect(shouldPreempt(cue("h", "health"), cue("m", "moment"))).toBe(false);
  });
});

describe("pill bounds", () => {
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
    expect(shouldProtectRecordingPill(true)).toBe(true);
    expect(shouldProtectRecordingPill(false)).toBe(false);
  });
});
