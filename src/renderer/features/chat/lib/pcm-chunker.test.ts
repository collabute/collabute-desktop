import { describe, expect, it } from "bun:test";
import { createPcmChunker, pcmBytesFor } from "./pcm-chunker";

describe("pcm chunker", () => {
  it("holds small blocks until a full chunk has gathered", () => {
    const chunker = createPcmChunker(6);

    expect(chunker.push(new Uint8Array([1, 2]))).toBeNull();
    expect(chunker.push(new Uint8Array([3, 4]))).toBeNull();
    expect(Array.from(chunker.push(new Uint8Array([5, 6, 7])) ?? [])).toEqual([
      1, 2, 3, 4, 5, 6, 7,
    ]);
    expect(chunker.flush()).toBeNull();
  });

  it("flushes the tail on stop and drops it on clear", () => {
    const chunker = createPcmChunker(100);
    chunker.push(new Uint8Array([1, 2]));
    expect(Array.from(chunker.flush() ?? [])).toEqual([1, 2]);

    chunker.push(new Uint8Array([3]));
    chunker.clear();
    expect(chunker.flush()).toBeNull();
  });

  it("sizes 100 ms of 24 kHz 16-bit mono audio", () => {
    expect(pcmBytesFor(100, 24_000)).toBe(4_800);
  });
});
