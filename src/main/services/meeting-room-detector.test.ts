import { describe, expect, it } from "bun:test";
import {
  MeetingRoomDetector,
  DEFAULT_DETECTOR_CONFIG,
} from "./meeting-room-detector";

const START = 1_700_000_000_000;

function feed(
  detector: MeetingRoomDetector,
  opts: {
    durationMs: number;
    stepMs?: number;
    micRms: number;
    systemRms: number;
    startAt?: number;
  }
): number {
  const step = opts.stepMs ?? 500;
  const start = opts.startAt ?? START;
  let t = start;
  const end = start + opts.durationMs;
  while (t < end) {
    detector.ingest("microphone", opts.micRms, t);
    detector.ingest("system", opts.systemRms, t);
    t += step;
  }
  return t;
}

describe("MeetingRoomDetector", () => {
  it("returns UNKNOWN during warmup", () => {
    const detector = new MeetingRoomDetector({}, START);
    feed(detector, { durationMs: 10_000, micRms: 0.5, systemRms: 0 });
    const result = detector.evaluate(START + 10_000);
    expect(result.mode).toBe("UNKNOWN");
    expect(result.locked).toBe(false);
  });

  it("locks to MEETING_ROOM when system silent + mic active for full window", () => {
    const detector = new MeetingRoomDetector({}, START);
    const end = feed(detector, {
      durationMs: DEFAULT_DETECTOR_CONFIG.windowMs,
      micRms: 0.5,
      systemRms: 0,
    });
    const result = detector.evaluate(end);
    expect(result.mode).toBe("MEETING_ROOM");
    expect(result.locked).toBe(true);
    expect(result.confidence).toBeGreaterThanOrEqual(
      DEFAULT_DETECTOR_CONFIG.lockConfidence
    );
  });

  it("stays STANDARD (returns UNKNOWN) when both streams active", () => {
    const detector = new MeetingRoomDetector({}, START);
    const end = feed(detector, {
      durationMs: DEFAULT_DETECTOR_CONFIG.windowMs,
      micRms: 0.5,
      systemRms: 0.5,
    });
    const result = detector.evaluate(end);
    expect(result.mode).toBe("UNKNOWN");
    expect(result.locked).toBe(false);
  });

  it("returns UNKNOWN when both streams silent", () => {
    const detector = new MeetingRoomDetector({}, START);
    const end = feed(detector, {
      durationMs: DEFAULT_DETECTOR_CONFIG.windowMs,
      micRms: 0,
      systemRms: 0,
    });
    const result = detector.evaluate(end);
    expect(result.mode).toBe("UNKNOWN");
  });

  it("never locks when screen permission was denied", () => {
    const detector = new MeetingRoomDetector({}, START);
    detector.setScreenPermissionGranted(false);
    const end = feed(detector, {
      durationMs: DEFAULT_DETECTOR_CONFIG.windowMs,
      micRms: 0.8,
      systemRms: 0,
    });
    const result = detector.evaluate(end);
    expect(result.mode).toBe("UNKNOWN");
    expect(result.locked).toBe(false);
  });

  it("stays locked on subsequent evaluations even if pattern changes", () => {
    const detector = new MeetingRoomDetector({}, START);
    let t = feed(detector, {
      durationMs: DEFAULT_DETECTOR_CONFIG.windowMs,
      micRms: 0.5,
      systemRms: 0,
    });
    expect(detector.evaluate(t).locked).toBe(true);

    t = feed(detector, {
      durationMs: 10_000,
      micRms: 0.1,
      systemRms: 0.5,
      startAt: t,
    });
    const result = detector.evaluate(t);
    expect(result.mode).toBe("MEETING_ROOM");
    expect(result.locked).toBe(true);
  });

  it("does not lock before window coverage is complete", () => {
    const detector = new MeetingRoomDetector({}, START);
    // Only 25s of data, past warmup but well short of 60s window
    const end = feed(detector, {
      durationMs: 25_000,
      micRms: 0.5,
      systemRms: 0,
    });
    const result = detector.evaluate(end);
    expect(result.locked).toBe(false);
  });
});
