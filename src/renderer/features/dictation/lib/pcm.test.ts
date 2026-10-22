import { describe, expect, it } from "bun:test";
import { decodePcm16, rms } from "./pcm";

describe("decodePcm16", () => {
  it("decodes little-endian samples", () => {
    // 0x4000 = 16384 → 0.5, 0xC000 = -16384 → -0.5
    const { samples, leftover } = decodePcm16(
      new Uint8Array([0x00, 0x40, 0x00, 0xc0]),
      null
    );
    expect(Array.from(samples)).toEqual([0.5, -0.5]);
    expect(leftover).toBeNull();
  });

  it("carries half a sample over to the next chunk", () => {
    const first = decodePcm16(new Uint8Array([0x00, 0x40, 0x00]), null);
    expect(first.samples.length).toBe(1);
    expect(Array.from(first.leftover ?? [])).toEqual([0x00]);
    const second = decodePcm16(new Uint8Array([0xc0]), first.leftover);
    expect(Array.from(second.samples)).toEqual([-0.5]);
    expect(second.leftover).toBeNull();
  });
});

describe("rms", () => {
  it("is zero for silence and capped at one", () => {
    expect(rms(new Float32Array(10))).toBe(0);
    expect(rms(new Float32Array([1, -1, 1]))).toBe(1);
  });
});
