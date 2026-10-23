import { describe, expect, it } from "bun:test";
import { isSpeechLevel, shouldEndTurn, soundsUnfinished } from "./end-of-turn";

const at = (
  now: number,
  lastSpeechAt: number,
  transcriptChangedAt: number,
  heardWords = true
) => shouldEndTurn({ now, heardWords, lastSpeechAt, transcriptChangedAt });

describe("end of a spoken turn", () => {
  it("never ends before any words arrived", () => {
    expect(at(10_000, 0, 0, false)).toBe(false);
  });

  it("ends soon after the mic goes quiet and the words settle", () => {
    // Stopped talking at 1000; last words landed at 1400 (they trail the voice).
    expect(at(1_700, 1_000, 1_400)).toBe(false);
    expect(at(1_900, 1_000, 1_400)).toBe(true);
  });

  it("waits while the words are still changing", () => {
    expect(at(2_000, 1_000, 1_800)).toBe(false);
  });

  it("keeps listening while the user is still talking", () => {
    expect(at(1_200, 1_100, 500)).toBe(false);
  });

  it("still ends in a noisy room once the words stop changing", () => {
    expect(at(3_000, 2_990, 1_600)).toBe(true);
  });

  it("treats the level floor as quiet", () => {
    expect(isSpeechLevel(0.14)).toBe(false);
    expect(isSpeechLevel(0.45)).toBe(true);
  });

  it("falls back to the transcript rule when the mic never sounded like speech", () => {
    expect(at(2_000, 0, 1_000)).toBe(false);
    expect(at(2_400, 0, 1_000)).toBe(true);
  });

  it("gives a pause mid-sentence time to think", () => {
    const turn = (now: number, transcript: string) =>
      shouldEndTurn({ now, heardWords: true, lastSpeechAt: 1_000, transcriptChangedAt: 1_400, transcript });
    expect(turn(1_900, "Book a room for Thursday.")).toBe(true);
    expect(turn(1_900, "Book a room for, um")).toBe(false);
    expect(turn(3_000, "Book a room for, um")).toBe(false);
    expect(turn(3_300, "Book a room for, um")).toBe(true);
  });

  it("hears an unfinished end", () => {
    expect(soundsUnfinished("send it to Ali and")).toBe(true);
    expect(soundsUnfinished("what's on my calendar, ")).toBe(true);
    expect(soundsUnfinished("uh")).toBe(true);
    expect(soundsUnfinished("what's on my calendar")).toBe(false);
    expect(soundsUnfinished("is it done?")).toBe(false);
  });
});
