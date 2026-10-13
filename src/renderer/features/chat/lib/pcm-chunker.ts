/**
 * Collects the audio worklet's ~3 ms PCM blocks into larger chunks. Sending
 * each block as its own WebSocket frame (~375 frames a second) made the
 * transcription service drop the stream a few seconds in.
 */
export interface PcmChunker {
  /** Add a block; returns a full chunk once enough audio has gathered. */
  push(block: Uint8Array): Uint8Array | null;
  /** Whatever is left, so the last words aren't lost on stop. */
  flush(): Uint8Array | null;
  clear(): void;
}

export function createPcmChunker(chunkBytes: number): PcmChunker {
  let blocks: Uint8Array[] = [];
  let size = 0;

  const take = (): Uint8Array | null => {
    if (size === 0) return null;
    const chunk = new Uint8Array(size);
    let offset = 0;
    for (const block of blocks) {
      chunk.set(block, offset);
      offset += block.byteLength;
    }
    blocks = [];
    size = 0;
    return chunk;
  };

  return {
    push(block) {
      if (block.byteLength === 0) return null;
      blocks.push(block);
      size += block.byteLength;
      return size >= chunkBytes ? take() : null;
    },
    flush: take,
    clear() {
      blocks = [];
      size = 0;
    },
  };
}

/** Bytes of 16-bit mono PCM in `ms` milliseconds at `sampleRate`. */
export function pcmBytesFor(ms: number, sampleRate: number): number {
  return Math.round((sampleRate * ms) / 1000) * 2;
}
