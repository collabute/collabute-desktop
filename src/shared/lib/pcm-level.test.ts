import { describe, expect, it } from "bun:test";
import { analyzePcmFloat32, scaledRmsLevel } from "./pcm-level";

function float32Buffer(samples: number[]): Buffer {
  const bytes = Buffer.alloc(samples.length * 4);
  for (let index = 0; index < samples.length; index++) {
    bytes.writeFloatLE(samples[index], index * 4);
  }
  return bytes;
}

describe("analyzePcmFloat32", () => {
  it("returns silence for an empty buffer", () => {
    expect(analyzePcmFloat32(Buffer.alloc(0))).toEqual({ rms: 0, peak: 0 });
  });

  it("reads peak and rms from Float32 PCM", () => {
    const level = analyzePcmFloat32(float32Buffer([0, 0.5, -0.5, 0]));
    expect(level.peak).toBeCloseTo(0.5);
    expect(level.rms).toBeCloseTo(Math.sqrt(0.5 / 4));
  });
});

describe("scaledRmsLevel", () => {
  it("caps at 1", () => {
    expect(scaledRmsLevel(1)).toBe(1);
  });
});
