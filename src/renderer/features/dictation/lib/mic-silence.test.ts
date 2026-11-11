import { describe, expect, it } from "bun:test";
import {
  createMicSilenceCheck,
  MIC_SILENT_LEVEL,
  pcm16Level,
} from "./mic-silence";

/** 100ms of 16 kHz PCM at a constant amplitude (in 16-bit steps). */
function chunk(amplitude: number): Uint8Array {
  const samples = new Int16Array(1_600);
  for (let i = 0; i < samples.length; i += 1)
    samples[i] = i % 2 ? amplitude : -amplitude;
  return new Uint8Array(samples.buffer);
}

describe("pcm16Level", () => {
  it("reads digital silence as zero and room noise above the bar", () => {
    expect(pcm16Level(chunk(0))).toBe(0);
    // ~-60 dBFS: a quiet room through a working mic.
    expect(pcm16Level(chunk(33))).toBeGreaterThan(MIC_SILENT_LEVEL);
    expect(pcm16Level(chunk(1))).toBeLessThan(MIC_SILENT_LEVEL);
  });
});

describe("createMicSilenceCheck", () => {
  it("warns once after 1.5s of digital silence", () => {
    const check = createMicSilenceCheck();
    const events = Array.from({ length: 20 }, () =>
      check.push(pcm16Level(chunk(0)), 100)
    );
    expect(events.filter(Boolean)).toEqual(["silent"]);
    expect(events.indexOf("silent")).toBe(14);
  });

  it("doesn't warn when the user just hasn't talked yet", () => {
    const check = createMicSilenceCheck();
    const events = Array.from({ length: 20 }, () =>
      check.push(pcm16Level(chunk(33)), 100)
    );
    expect(events.filter(Boolean)).toEqual(["sound"]);
  });

  it("clears the warning once sound arrives, and rearms after reset", () => {
    const check = createMicSilenceCheck();
    for (let i = 0; i < 15; i += 1) check.push(0, 100);
    expect(check.push(0, 100)).toBeNull();
    expect(check.push(0.5, 100)).toBe("sound");
    expect(check.push(0, 10_000)).toBeNull();
    check.reset();
    expect(check.push(0, 1_500)).toBe("silent");
  });
});
