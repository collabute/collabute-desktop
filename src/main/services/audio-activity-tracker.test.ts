import { describe, expect, it } from "bun:test";
import { AudioActivityTracker } from "./audio-activity-tracker";

describe("AudioActivityTracker", () => {
  it("ignores sub-threshold RMS", () => {
    const tracker = new AudioActivityTracker(0.02);
    tracker.ingest(0.01, 1_000);
    expect(tracker.hasHeardSpeech()).toBe(false);
    expect(tracker.hadSpeechWithin(45_000, 2_000)).toBe(false);
  });

  it("vetoes while speech is recent", () => {
    const tracker = new AudioActivityTracker(0.02);
    tracker.ingest(0.05, 1_000);
    expect(tracker.hasHeardSpeech()).toBe(true);
    expect(tracker.hadSpeechWithin(45_000, 20_000)).toBe(true);
    expect(tracker.hadSpeechWithin(45_000, 50_000)).toBe(false);
  });

  it("resets cleanly", () => {
    const tracker = new AudioActivityTracker();
    tracker.ingest(0.1, 1_000);
    tracker.reset();
    expect(tracker.hasHeardSpeech()).toBe(false);
    expect(tracker.getLastSpeechAt()).toBeNull();
    expect(tracker.getLastMicSpeechAt()).toBeNull();
    expect(tracker.getLastSystemSpeechAt()).toBeNull();
  });

  it("tracks mic and desktop speech separately", () => {
    const tracker = new AudioActivityTracker(0.02);
    tracker.ingest(0.05, 1_000, "microphone");
    tracker.ingest(0.08, 2_000, "system");
    expect(tracker.getLastMicSpeechAt()).toBe(1_000);
    expect(tracker.getLastSystemSpeechAt()).toBe(2_000);
    expect(tracker.getLastSpeechAt()).toBe(2_000);
  });

  it("does not count room tone as speech by default", () => {
    const tracker = new AudioActivityTracker();
    // Raw RMS 0.015 (fan, room tone) scaled x3.
    tracker.ingest(0.045, 1_000, "microphone");
    expect(tracker.getLastMicSpeechAt()).toBeNull();
    // Raw RMS 0.05 (a voice).
    tracker.ingest(0.15, 2_000, "microphone");
    expect(tracker.getLastMicSpeechAt()).toBe(2_000);
  });

  it("counts a transcribed line as speech on its channel", () => {
    const tracker = new AudioActivityTracker();
    tracker.noteSpeech(3_000, "system");
    expect(tracker.getLastSystemSpeechAt()).toBe(3_000);
    expect(tracker.getLastMicSpeechAt()).toBeNull();
    expect(tracker.hasHeardSpeech()).toBe(true);
  });
});
